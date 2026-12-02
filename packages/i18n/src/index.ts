export type Locale = 'es' | 'en';

type Structure<T> = {
  [K in keyof T]: T[K] extends string ? string : Structure<T[K]>;
};

export type Dictionary = Structure<typeof import('./locales/es').default>;

export const locales: readonly Locale[] = ['es', 'en'];
export const defaultLocale: Locale = 'es';

export function isLocale(value: string | undefined): value is Locale {
  return value === 'es' || value === 'en';
}

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  const module = locale === 'en' ? await import('./locales/en') : await import('./locales/es');
  return module.default as Dictionary;
}

/**
 * Resuelve una clave con notación de puntos sobre un diccionario cargado.
 * Si la clave no existe devuelve la propia clave, de forma que un texto sin
 * traducir sea visible en lugar de quedar vacío.
 */
export function translate(dictionary: Dictionary, key: string): string {
  const parts = key.split('.');
  let current: unknown = dictionary;

  for (const part of parts) {
    if (typeof current !== 'object' || current === null || !(part in current)) {
      return key;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return typeof current === 'string' ? current : key;
}
