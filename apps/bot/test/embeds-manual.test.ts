import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = resolve(import.meta.dirname, '../src');

function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('plantillas de embeds del panel', () => {
  it('el bot solo toca las plantillas desde el comando /embed', () => {
    const users = files(source)
      .filter((path) => readFileSync(path, 'utf8').includes('embedMessage'))
      .map((path) => relative(source, path).replaceAll('\\', '/'));

    // Las plantillas se envían únicamente cuando el usuario lo pide desde el
    // panel; ningún proceso periódico debe leerlas para publicarlas.
    expect(users).toEqual(['content/commands.ts']);
  });
});
