import { spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const standaloneRoot = resolve(root, 'apps', 'web', '.next', 'standalone', 'apps', 'web');
const staticSource = resolve(root, 'apps', 'web', '.next', 'static');
const staticTarget = resolve(standaloneRoot, '.next', 'static');

/**
 * El servidor standalone de Next no incluye los archivos estáticos: hay que
 * copiarlos junto al servidor generado antes de arrancarlo.
 */
if (existsSync(staticSource)) {
  cpSync(staticSource, staticTarget, { recursive: true });
}

const port = Number(process.argv[2] ?? 3500);

const server = spawn(process.execPath, ['server.js'], {
  cwd: standaloneRoot,
  env: { ...process.env, PORT: String(port), NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

server.stdout.on('data', (d) => process.stdout.write(`[srv] ${d}`));
server.stderr.on('data', (d) => process.stderr.write(`[srv] ${d}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.kill();
    process.exit(0);
  });
}
