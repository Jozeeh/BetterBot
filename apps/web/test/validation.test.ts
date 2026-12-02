import { describe, expect, it } from 'vitest';
import { evaluatePassword, isEmailValid, isUsernameValid } from '../src/lib/install/validation';

describe('evaluatePassword', () => {
  it('rechaza contraseñas cortas', () => {
    const result = evaluatePassword('Ab1!');
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.includes('12 caracteres'))).toBe(true);
  });

  it('rechaza contraseñas sin símbolos', () => {
    const result = evaluatePassword('ContrasenaLarga123');
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.includes('símbolo'))).toBe(true);
  });

  it('rechaza contraseñas comunes', () => {
    const result = evaluatePassword('password1234');
    expect(result.valid).toBe(false);
  });

  it('acepta una contraseña que cumple la política', () => {
    const result = evaluatePassword('Girasol#2026Verde');
    expect(result.valid).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(4);
  });
});

describe('isEmailValid', () => {
  it('acepta correos válidos', () => {
    expect(isEmailValid('admin@example.com')).toBe(true);
  });

  it('rechaza correos sin dominio', () => {
    expect(isEmailValid('admin@')).toBe(false);
  });

  it('rechaza correos con espacios', () => {
    expect(isEmailValid('admin @example.com')).toBe(false);
  });
});

describe('isUsernameValid', () => {
  it('acepta usuarios alfanuméricos', () => {
    expect(isUsernameValid('jose.admin')).toBe(true);
  });

  it('rechaza usuarios demasiado cortos', () => {
    expect(isUsernameValid('ab')).toBe(false);
  });

  it('rechaza caracteres no permitidos', () => {
    expect(isUsernameValid('jose admin')).toBe(false);
  });
});
