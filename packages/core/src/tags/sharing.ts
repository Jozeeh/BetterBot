import { randomInt } from 'node:crypto';

/** Alfabeto sin caracteres ambiguos (sin 0/O, 1/I/l) para dictar el enlace. */
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const DEFAULT_LENGTH = 7;

/**
 * Genera un identificador público para compartir un tag. Es aleatorio y usa un
 * alfabeto sin caracteres que se confunden al leer un enlace en voz alta.
 */
export function generatePublicId(length = DEFAULT_LENGTH): string {
  const size = Math.max(4, Math.min(Math.floor(length), 32));
  let output = '';

  for (let index = 0; index < size; index += 1) {
    output += ALPHABET[randomInt(ALPHABET.length)];
  }

  return output;
}

/**
 * Normaliza un identificador introducido por el usuario o tomado de una URL.
 * Acepta mayúsculas y los caracteres ambiguos habituales, que se traducen.
 */
export function normalizePublicId(input: string): string | null {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/o/g, '0')
    .replace(/[il1]/g, '1')
    .replace(/[^a-z0-9]/g, '');

  if (cleaned.length < 4 || cleaned.length > 32) {
    return null;
  }

  return cleaned;
}

/** Comprueba el formato de un identificador público sin normalizarlo. */
export function isValidPublicId(value: string): boolean {
  return /^[a-z0-9]{4,32}$/.test(value);
}

/**
 * Extrae el identificador de una URL compartida o de la forma corta. Devuelve
 * null si el texto no contiene un identificador válido.
 */
export function parseShareUrl(input: string): string | null {
  const trimmed = input.trim();

  if (!trimmed) {
    return null;
  }

  const match = trimmed.match(/\/t\/([a-zA-Z0-9]+)/);
  if (match?.[1]) {
    return normalizePublicId(match[1]);
  }

  // Una URL sin la ruta /t/ no es un enlace compartido válido.
  if (trimmed.includes('/') || trimmed.includes(':')) {
    return null;
  }

  return normalizePublicId(trimmed);
}

/** Construye la ruta pública del tag a partir de su identificador. */
export function sharePath(publicId: string): string {
  return `/t/${publicId}`;
}

/** Construye la URL absoluta para mostrar en Discord. */
export function shareUrl(baseUrl: string, publicId: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return `${base}${sharePath(publicId)}`;
}

export interface PublicTagView {
  name: string;
  content: string;
  uses: number;
  aliases: string[];
}

/**
 * Decide si un tag puede mostrarse públicamente. Un tag no compartido, o uno
 * marcado como NSFW, nunca se expone en la ruta pública.
 */
export function isPubliclyVisible(
  tag: { shared: boolean; publicId: string | null; nsfw: boolean } | null,
): boolean {
  return Boolean(tag && tag.shared && tag.publicId && !tag.nsfw);
}

/** Recorta el contenido para mostrarlo en una vista previa pública. */
export function previewContent(content: string, maxLength = 280): string {
  const normalized = content.replace(/\s+/g, ' ').trim();

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}
