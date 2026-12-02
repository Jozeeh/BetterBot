import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const rootDir = resolve(appDir, '..', '..');
const nextDir = resolve(appDir, '.next');
const standalone = resolve(nextDir, 'standalone');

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

const children = [];

function startProcess(name, command, args, options) {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  children.push({ name, child });

  child.on('exit', (code, signal) => {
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

const port = process.env.PORT ?? '3000';
const webEntry = resolve(standalone, 'apps', 'web', 'server.js');

startProcess('web', process.execPath, [webEntry], {
  cwd: resolve(standalone, 'apps', 'web'),
  env: { ...process.env, PORT: port },
});

// El bot se ejecuta como un proceso independiente: mantiene las conexiones con
// Discord y sincroniza los servidores que se muestran en el panel. Los fallos
// del bot no deben tumbar la interfaz web, por eso cada uno se supervisa aparte.
const botEntry = resolve(rootDir, 'apps', 'bot', 'src', 'index.ts');

if (existsSync(botEntry)) {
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

function shutdown(signal) {
  for (const { child } of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
  process.exit(0);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(signal));
}
