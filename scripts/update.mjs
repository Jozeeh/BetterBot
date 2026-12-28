import { spawn } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createInitialState,
  finishState,
  isOfficialRepoUrl,
  isValidReleaseTag,
  normalizeReleaseTag,
  setStepState,
  writeStateAtomic,
} from './update-lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const dataDir = process.env.DATA_DIR
  ? isAbsolute(process.env.DATA_DIR)
    ? process.env.DATA_DIR
    : resolve(repoRoot, process.env.DATA_DIR)
  : resolve(repoRoot, 'data');

const logPath = resolve(dataDir, 'update.log');
const statePath = resolve(dataDir, 'update-state.json');
const lockPath = resolve(dataDir, 'update.lock');
const restartFlagPath = resolve(dataDir, 'restart.flag');

mkdirSync(dataDir, { recursive: true });

function appendLog(message) {
  const timestamp = new Date().toISOString();
  const lines = String(message).split(/\r?\n/);
  for (const line of lines) {
    appendFileSync(logPath, `[${timestamp}] ${line}\n`, 'utf8');
  }
}

function readLockPid() {
  try {
    const raw = readFileSync(lockPath, 'utf8').trim();
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Number.isInteger(parsed.pid)) {
        return parsed.pid;
      }
    } catch {
      // Formato antiguo: el archivo solo contiene el PID.
    }
    const parsedNumber = Number.parseInt(raw, 10);
    return Number.isInteger(parsedNumber) ? parsedNumber : null;
  } catch {
    return null;
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return Boolean(error && error.code === 'EPERM');
  }
}

function acquireLock() {
  const payload = `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(lockPath, payload, { encoding: 'utf8', flag: 'wx' });
      return true;
    } catch (error) {
      if (!error || error.code !== 'EEXIST') {
        throw error;
      }
      const existingPid = readLockPid();
      if (existingPid !== null && isProcessAlive(existingPid)) {
        return false;
      }
      try {
        unlinkSync(lockPath);
      } catch {
        // Otro proceso pudo retirar el bloqueo caducado a la vez.
      }
    }
  }
  return false;
}

function runCommand(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    let output = '';
    let lastLine = '';
    const buffers = { stdout: '', stderr: '' };

    let child;
    try {
      child = spawn(command, args, {
        cwd: options.cwd ?? repoRoot,
        env: options.env ?? process.env,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      rejectPromise(error);
      return;
    }

    function consume(streamName, chunk) {
      const text = chunk.toString();
      output += text;
      buffers[streamName] += text;
      const lines = buffers[streamName].split(/\r?\n/);
      buffers[streamName] = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) {
          appendLog(line);
          lastLine = line.trim();
        }
      }
    }

    function flush(streamName) {
      const remainder = buffers[streamName].trim();
      if (remainder) {
        appendLog(remainder);
        lastLine = remainder;
      }
      buffers[streamName] = '';
    }

    child.stdout?.on('data', (chunk) => consume('stdout', chunk));
    child.stderr?.on('data', (chunk) => consume('stderr', chunk));
    child.on('error', (error) => rejectPromise(error));
    child.on('close', (code) => {
      flush('stdout');
      flush('stderr');
      resolvePromise({ code: code ?? 1, lastLine, output });
    });
  });
}

async function runChecked(command, args, options, fallbackDetail) {
  const result = await runCommand(command, args, options);
  if (result.code !== 0) {
    const detail = result.lastLine || `código de salida ${result.code}`;
    throw new Error(`${command} ${args[0] ?? ''}: ${detail} (código ${result.code})`.trim());
  }
  return result.lastLine || fallbackDetail;
}

function getRawTag() {
  return process.argv[2] ?? '';
}

if (!isValidReleaseTag(getRawTag())) {
  const message = 'Uso: node scripts/update.mjs vX.Y.Z (etiqueta de versión no válida)';
  appendLog(message);
  console.error(message);
  process.exit(1);
}

const tag = normalizeReleaseTag(getRawTag());

if (!acquireLock()) {
  const message = 'Ya hay una actualización en curso';
  appendLog(message);
  console.error(message);
  process.exit(1);
}

let state = createInitialState(tag);
writeStateAtomic(statePath, state);
appendLog(`Inicio de la actualización a ${tag}`);

async function runStep(name, action) {
  state = setStepState(state, name, 'running', '', new Date().toISOString());
  writeStateAtomic(statePath, state);
  appendLog(`== ${name} ==`);
  try {
    const detail = await action();
    state = setStepState(state, name, 'done', detail ?? '', new Date().toISOString());
    writeStateAtomic(statePath, state);
    appendLog(`OK ${name}: ${state.steps.find((step) => step.name === name)?.detail ?? ''}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    state = setStepState(state, name, 'error', message, new Date().toISOString());
    state = finishState(
      state,
      'error',
      `Error en el paso «${name}»: ${message}`,
      new Date().toISOString(),
    );
    writeStateAtomic(statePath, state);
    appendLog(`ERROR ${name}: ${message}`);
    throw error;
  }
}

try {
  await runStep('comprobar', async () => {
    const remote = await runCommand('git', ['remote', 'get-url', 'origin'], { cwd: repoRoot });
    if (remote.code !== 0) {
      throw new Error('No se pudo leer el remoto origin');
    }
    const remoteUrl = remote.output.trim();
    if (!isOfficialRepoUrl(remoteUrl)) {
      throw new Error('El remoto origin no es el repositorio oficial de BetterBot');
    }

    const status = await runCommand('git', ['status', '--porcelain'], { cwd: repoRoot });
    if (status.code !== 0) {
      throw new Error('No se pudo comprobar el estado del repositorio');
    }
    if (status.output.trim().length > 0) {
      throw new Error('El árbol de trabajo tiene cambios sin confirmar');
    }
    return 'Remoto oficial y árbol limpio';
  });

  await runStep('descargar', async () => {
    return runChecked(
      'git',
      ['fetch', '--tags', '--force', 'origin'],
      { cwd: repoRoot },
      'Tags descargados',
    );
  });

  await runStep('cambiar versión', async () => {
    return runChecked('git', ['checkout', '-B', 'deploy', tag], { cwd: repoRoot }, `En ${tag}`);
  });

  await runStep('instalar dependencias', async () => {
    return runChecked(
      'pnpm',
      ['install', '--frozen-lockfile'],
      { cwd: repoRoot },
      'Dependencias instaladas',
    );
  });

  await runStep('generar Prisma', async () => {
    return runChecked(
      'pnpm',
      ['--filter', '@betterbot/db', 'generate'],
      { cwd: repoRoot },
      'Cliente Prisma generado',
    );
  });

  await runStep('compilar', async () => {
    const env = {
      ...process.env,
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgresql://placeholder:placeholder@localhost:5432/placeholder',
      DATABASE_PROVIDER: process.env.DATABASE_PROVIDER ?? 'postgresql',
    };
    return runChecked('pnpm', ['build'], { cwd: repoRoot, env }, 'Build completado');
  });

  state = finishState(
    state,
    'done',
    'Actualización instalada correctamente',
    new Date().toISOString(),
  );
  writeStateAtomic(statePath, state);
  writeFileSync(restartFlagPath, `${tag}\n`, 'utf8');
  appendLog(`Actualización a ${tag} completada; se solicita el reinicio`);
  try {
    if (process.ppid > 1) {
      process.kill(process.ppid, 'SIGTERM');
    }
  } catch (error) {
    appendLog(
      `No se pudo señalar al proceso padre: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (state.status !== 'error') {
    state = finishState(state, 'error', message, new Date().toISOString());
    writeStateAtomic(statePath, state);
  }
  appendLog(`Actualización fallida: ${message}`);
  console.error(message);
  process.exitCode = 1;
} finally {
  try {
    if (existsSync(lockPath)) {
      const lockPid = readLockPid();
      if (lockPid === process.pid) {
        unlinkSync(lockPath);
      }
    }
  } catch {
    // El bloqueo se limpia aunque falle el borrado.
  }
}
