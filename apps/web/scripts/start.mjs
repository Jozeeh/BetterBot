import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const nextDir = resolve(appDir, '.next');
const standalone = resolve(nextDir, 'standalone');

/**
 * El servidor standalone de Next no copia los archivos estáticos ni la carpeta
 * pública. Se copian antes de arrancar para que el despliegue sirva CSS y JS.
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

const port = process.env.PORT ?? '3000';
const serverPath = resolve(standalone, 'apps', 'web', 'server.js');

const server = spawn(process.execPath, [serverPath], {
  cwd: resolve(standalone, 'apps', 'web'),
  env: { ...process.env, PORT: port },
  stdio: 'inherit',
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.kill(signal);
    process.exit(0);
  });
}

server.on('close', (code) => {
  process.exit(code ?? 0);
});
