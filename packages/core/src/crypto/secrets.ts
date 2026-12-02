import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

function deriveKey(secret: string): Buffer {
  const key = Buffer.from(secret, 'base64');
  if (key.length < 32) {
    throw new Error('La clave de cifrado debe tener al menos 32 bytes en base64');
  }
  return key.subarray(0, 32);
}

/**
 * Cifra un valor sensible con AES-256-GCM. El resultado contiene el vector de
 * inicialización, la etiqueta de autenticación y el contenido, separados por
 * dos puntos, todos en base64.
 */
export function encryptSecret(plain: string, base64Key: string): string {
  const key = deriveKey(base64Key);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string, base64Key: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(':');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Formato de secreto no válido');
  }

  const key = deriveKey(base64Key);
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskSecret(secret: string): string {
  if (secret.length <= 4) {
    return '*'.repeat(secret.length);
  }
  return `${'*'.repeat(Math.max(secret.length - 4, 4))}${secret.slice(-4)}`;
}
