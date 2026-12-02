import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROVIDERS = ['postgresql', 'mysql', 'sqlite'] as const;
type Provider = (typeof PROVIDERS)[number];

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(here, '..', 'prisma', 'schema.prisma');

function isProvider(value: string | undefined): value is Provider {
  return value !== undefined && (PROVIDERS as readonly string[]).includes(value);
}

async function main(): Promise<void> {
  const requested = process.argv[2] ?? process.env.DATABASE_PROVIDER;

  if (!isProvider(requested)) {
    console.error(
      `Proveedor no válido: ${requested ?? '(sin especificar)'}. Usa uno de: ${PROVIDERS.join(', ')}`,
    );
    process.exitCode = 1;
    return;
  }

  const source = await readFile(schemaPath, 'utf8');
  const updated = source.replace(/(datasource\s+db\s*\{[^}]*?provider\s*=\s*)"[^"]*"/s, `$1"${requested}"`);

  if (updated === source) {
    console.log(`El esquema ya está configurado para ${requested}.`);
    return;
  }

  await writeFile(schemaPath, updated, 'utf8');
  console.log(`Esquema configurado para ${requested}.`);
}

void main();
