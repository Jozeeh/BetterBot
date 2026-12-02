import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

let loaded = false;

function parseEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const separator = line.indexOf('=');
    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

function findEnvFile(start: string): string | null {
  let current = start;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = resolve(current, '.env');
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
  return null;
}

/**
 * Carga el archivo .env si las variables no están presentes. Permite que una
 * instancia recién instalada funcione sin reiniciar el proceso: el instalador
 * escribe el archivo y el cliente de base de datos lo lee en su primer uso.
 */
export function loadRuntimeEnv(): void {
  if (loaded) {
    return;
  }
  loaded = true;

  if (process.env.DATABASE_URL) {
    return;
  }

  const envFile = findEnvFile(process.cwd());
  if (!envFile) {
    return;
  }

  const values = parseEnv(readFileSync(envFile, 'utf8'));
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}
