import { describe, expect, it } from 'vitest';
import { APP_VERSION, normalizeVersion } from '../src/lib/version';

describe('versión de la aplicación', () => {
  it('usa 0.0.0 cuando no hay variable de entorno', () => {
    expect(normalizeVersion(undefined)).toBe('0.0.0');
    expect(normalizeVersion('   ')).toBe('0.0.0');
  });

  it('conserva la versión recibida sin espacios', () => {
    expect(normalizeVersion(' 1.2.3 ')).toBe('1.2.3');
  });

  it('exporta una versión no vacía', () => {
    expect(APP_VERSION.length).toBeGreaterThan(0);
  });
});
