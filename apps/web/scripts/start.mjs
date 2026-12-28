import { spawn } from 'node:child_process';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const rootDir = resolve(appDir, '..', '..');
const nextDir = resolve(appDir, '.next');
const standalone = resolve(nextDir, 'standalone');
const dataDir = process.env.DATA_DIR
  ? isAbsolute(process.env.DATA_DIR)
    ? process.env.DATA_DIR
    : resolve(rootDir, process.env.DATA_DIR)
  : resolve(rootDir, 'data');
const restartFlag = resolve(dataDir, 'restart.flag');

/**
 * El servidor standalone de Next no incluye los archivos estáticos ni la
 * carpeta pública. Se copian antes de arrancar para que el despliegue sirva
 * CSS y JavaScript.
 */
function prepareStandalone() {
  const staticSource = resolve(nextDir, 'static');
  const staticTarget = resolve(standalone, 'apps', 'web', '.next', 'static');

  if (existsSync(staticSource)) {
    mkdirSync(dirname(staticTarget), { recursive: true });
    cpSync(staticSource, staticTarget, { recursive: true });
  }

  const publicSource = resolve(appDir, 'public');
  const publicTarget = resolve(standalone, 'apps', 'web', 'public');

  if (existsSync(publicSource)) {
    mkdirSync(dirname(publicTarget), { recursive: true });
    cpSync(publicSource, publicTarget, { recursive: true });
  }
}

prepareStandalone();

const children = new Map();
let shuttingDown = false;
let restarting = false;

function startProcess(name, command, args, options) {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  children.set(name, child);

  child.on('exit', (code, signal) => {
    if (children.get(name) === child) {
      children.delete(name);
    }

    if (name === 'web' && !shuttingDown && !restarting && existsSync(restartFlag)) {
      restarting = true;
      void restartAfterUpdate();
      return;
    }

    if (signal) {
      return;
    }
    console.error(`[supervisor] El proceso ${name} terminó con código ${code}`);
  });

  child.on('error', (error) => {
    console.error(`[supervisor] No se pudo iniciar ${name}: ${error.message}`);
  });

  return child;
}

function stopProcess(name, signal, timeoutMs = 5000) {
  const child = children.get(name);
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }

  return new Promise((resolvePromise) => {
    let finished = false;
    let timer = null;
    const done = () => {
      if (finished) {
        return;
      }
      finished = true;
      if (timer) {
        clearTimeout(timer);
      }
      resolvePromise();
    };

    timer = setTimeout(() => {
      try {
        if (child.exitCode === null) {
          child.kill('SIGKILL');
        }
      } catch {
        // El proceso ya terminó.
      }
      done();
    }, timeoutMs);
    timer.unref?.();

    child.once('exit', done);
    child.once('error', done);
    if (!child.killed) {
      child.kill(signal);
    }
  });
}

async function restartAfterUpdate() {
  try {
    unlinkSync(restartFlag);
  } catch {
    // Otra ejecución pudo retirar el flag antes de leerlo.
  }

  console.log('[supervisor] Actualización instalada; reiniciando los procesos');
  await stopProcess('bot', 'SIGTERM');
  prepareStandalone();
  restarting = false;
  startWeb();
  startBot();
}

const port = process.env.PORT ?? '3000';
const webEntry = resolve(standalone, 'apps', 'web', 'server.js');

function startWeb() {
  startProcess('web', process.execPath, [webEntry], {
    cwd: resolve(standalone, 'apps', 'web'),
    env: { ...process.env, PORT: port },
  });
}

// El bot se ejecuta como un proceso independiente: mantiene las conexiones con
// Discord y sincroniza los servidores que se muestran en el panel. Los fallos
// del bot no deben tumbar la interfaz web, por eso cada uno se supervisa aparte.
const botEntry = resolve(rootDir, 'apps', 'bot', 'src', 'index.ts');

function startBot() {
  if (!existsSync(botEntry)) {
    return;
  }

  const runnerCandidates = [
    resolve(rootDir, 'apps', 'bot', 'node_modules', 'tsx', 'dist', 'cli.mjs'),
    resolve(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
  ];
  const runner = runnerCandidates.find((candidate) => existsSync(candidate));

  if (runner) {
    startProcess('bot', process.execPath, [runner, botEntry], {
      cwd: resolve(rootDir, 'apps', 'bot'),
      env: process.env,
    });
  } else {
    console.error('[supervisor] No se encontró tsx: el bot no se iniciará');
  }
}

startWeb();
startBot();

function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  for (const child of children.values()) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
  process.exit(0);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(signal));
}
