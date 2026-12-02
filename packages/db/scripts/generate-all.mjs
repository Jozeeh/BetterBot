import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROVIDERS = ['postgresql', 'mysql', 'sqlite'];

const here = dirname(fileURLToPath(import.meta.url));
const prismaDir = resolve(here, '..', 'prisma');
const sourceSchema = join(prismaDir, 'schema.prisma');
const workDir = join(prismaDir, '.generated');
const prismaCli = resolve(here, '..', 'node_modules', 'prisma', 'build', 'index.js');

/**
 * Genera un cliente de Prisma por cada motor soportado. La instancia elige el
 * cliente en tiempo de ejecución según DATABASE_PROVIDER, lo que permite
 * cambiar de base de datos sin recompilar la aplicación.
 */
function generateFor(provider) {
  const schema = readFileSync(sourceSchema, 'utf8')
    .replace(/(datasource\s+db\s*\{[^}]*?provider\s*=\s*)"[^"]*"/s, `$1"${provider}"`)
    .replace(
      /(generator\s+client\s*\{[^}]*?output\s*=\s*)"[^"]*"/s,
      `$1"../../generated/${provider}"`,
    );

  const target = join(workDir, `${provider}.prisma`);
  writeFileSync(target, schema, 'utf8');

  execFileSync(process.execPath, [prismaCli, 'generate', '--schema', target], {
    cwd: resolve(here, '..'),
    stdio: 'inherit',
  });
}

mkdirSync(workDir, { recursive: true });

for (const provider of PROVIDERS) {
  console.log(`Generando cliente para ${provider}...`);
  generateFor(provider);
}

rmSync(workDir, { recursive: true, force: true });
console.log('Clientes generados.');
