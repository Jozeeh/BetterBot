/**
 * Normaliza la versión de la aplicación: recorta espacios y usa `0.0.0` si no
 * viene definida en el entorno.
 */
export function normalizeVersion(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : '0.0.0';
}

/** Versión de la aplicación embebida en el build desde package.json. */
export const APP_VERSION = normalizeVersion(process.env.NEXT_PUBLIC_APP_VERSION);
