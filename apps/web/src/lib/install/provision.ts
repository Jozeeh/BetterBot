import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { workspaceRoot } from '../paths';

export interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

const requireFromRoot = createRequire(resolve(workspaceRoot(), 'package.json'));

function resolvePrismaCli(): string {
  const candidates = [
    resolve(workspaceRoot(), 'node_modules', 'prisma', 'build', 'index.js'),
    resolve(workspaceRoot(), 'packages', 'db', 'node_modules', 'prisma', 'build', 'index.js'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  try {
    return requireFromRoot.resolve('prisma/build/index.js');
  } catch {
    throw new Error('No se encontró la interfaz de línea de comandos de Prisma');
  }
}

function run(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<CommandResult> {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });

    child.on('error', (error) => {
      resolvePromise({ code: -1, stdout, stderr: `${stderr}${error.message}` });
    });

    child.on('close', (code) => {
      resolvePromise({ code: code ?? -1, stdout, stderr });
    });
  });
}

/**
 * Prepara la base de datos para el proveedor elegido y crea el esquema.
 * El proveedor se escribe en el archivo de Prisma antes de generar las tablas,
 * porque Prisma lo requiere en tiempo de compilación.
 */
export async function provisionDatabase(params: {
  provider: 'postgresql' | 'mysql' | 'sqlite';
  url: string;
}): Promise<CommandResult> {
  const root = workspaceRoot();
  const dbDir = resolve(root, 'packages', 'db');

  if (params.provider === 'sqlite') {
    const filePath = params.url.replace(/^file:/, '');
    const { mkdir } = await import('node:fs/promises');
    const { dirname } = await import('node:path');
    await mkdir(dirname(filePath), { recursive: true });
  }
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: params.url,
    DATABASE_PROVIDER: params.provider,
  };

  const select = await run(
    process.execPath,
    ['scripts/select-provider.mjs', params.provider],
    dbDir,
    env,
  );
  if (select.code !== 0) {
    return select;
  }

  const prismaCli = resolvePrismaCli();
  const push = await run(
    process.execPath,
    [prismaCli, 'db', 'push', '--skip-generate'],
    dbDir,
    env,
  );
  if (push.code !== 0) {
    return push;
  }

  return { code: 0, stdout: push.stdout, stderr: push.stderr };
}
