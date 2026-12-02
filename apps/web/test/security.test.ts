import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, maskSecret } from '../src/lib/crypto/secrets';
import { hashPassword, verifyPassword } from '../src/lib/auth/password';

const key = randomBytes(32).toString('base64');

describe('cifrado de secretos', () => {
  it('descifra el valor original', () => {
    const plain = 'MTA2NDIzNDU2Nzg5MDEyMzQ1Njc4.abcdef.ghijkl';
    const encrypted = encryptSecret(plain, key);
    expect(decryptSecret(encrypted, key)).toBe(plain);
  });

  it('genera un valor distinto en cada cifrado', () => {
    const first = encryptSecret('mismo-valor', key);
    const second = encryptSecret('mismo-valor', key);
    expect(first).not.toBe(second);
  });

  it('falla al descifrar con otra clave', () => {
    const encrypted = encryptSecret('secreto', key);
    const otherKey = randomBytes(32).toString('base64');
    expect(() => decryptSecret(encrypted, otherKey)).toThrow();
  });
});

describe('maskSecret', () => {
  it('conserva los últimos cuatro caracteres', () => {
    expect(maskSecret('abcdefghijkl')).toMatch(/ijkl$/);
  });

  it('oculta por completo los valores muy cortos', () => {
    expect(maskSecret('abc')).toBe('***');
  });
});

describe('hashing de contraseñas', () => {
  it('verifica una contraseña correcta', async () => {
    const hash = await hashPassword('Girasol#2026Verde');
    await expect(verifyPassword('Girasol#2026Verde', hash)).resolves.toBe(true);
  });

  it('rechaza una contraseña incorrecta', async () => {
    const hash = await hashPassword('Girasol#2026Verde');
    await expect(verifyPassword('OtraClave#2026', hash)).resolves.toBe(false);
  });

  it('genera hashes distintos por el salt', async () => {
    const first = await hashPassword('MismaClave#2026');
    const second = await hashPassword('MismaClave#2026');
    expect(first).not.toBe(second);
  });

  it('rechaza formatos no reconocidos', async () => {
    await expect(verifyPassword('x', 'formato-invalido')).resolves.toBe(false);
  });
});
