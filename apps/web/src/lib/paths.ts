import { existsSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

let cachedRoot: string | null = null;

function findUp(start: string): string | null {
  let current = start;
  for (let depth = 0; depth < 8; depth += 1) {
    if (existsSync(resolve(current, 'pnpm-workspace.yaml'))) {
      return current;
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
 * Raíz del monorepo. Las rutas de datos y almacenamiento se resuelven aquí y no
 * respecto al directorio de la aplicación web, para que el instalador y los
 * procesos del bot compartan los mismos archivos.
 *
 * Se busca el marcador del monorepo desde el propio módulo y, si el despliegue
 * no lo incluye (por ejemplo un build standalone), desde el directorio de
 * trabajo del proceso.
 */
export function workspaceRoot(): string {
  if (cachedRoot) {
    return cachedRoot;
  }

  const fromModule = findUp(dirname(fileURLToPath(import.meta.url)));
  const fromCwd = findUp(process.cwd());

  cachedRoot = fromModule ?? fromCwd ?? process.cwd();
  return cachedRoot;
}

export function resolveFromRoot(value: string): string {
  return isAbsolute(value) ? value : resolve(workspaceRoot(), value);
}
