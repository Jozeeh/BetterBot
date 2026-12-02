import { describe, expect, it } from 'vitest';
import {
  generatePublicId,
  normalizePublicId,
  isValidPublicId,
  parseShareUrl,
  sharePath,
  shareUrl,
  isPubliclyVisible,
  previewContent,
} from '../src/index';

describe('generatePublicId', () => {
  it('genera 7 caracteres por defecto', () => {
    expect(generatePublicId()).toHaveLength(7);
  });

  it('respeta la longitud pedida', () => {
    expect(generatePublicId(12)).toHaveLength(12);
  });

  it('no usa caracteres ambiguos', () => {
    for (let index = 0; index < 40; index += 1) {
      expect(generatePublicId()).not.toMatch(/[01lo]/);
    }
  });

  it('solo contiene caracteres del alfabeto permitido', () => {
    expect(generatePublicId()).toMatch(/^[2-9a-km-z]+$/);
  });

  it('acota longitudes extremas', () => {
    expect(generatePublicId(1).length).toBeGreaterThanOrEqual(4);
    expect(generatePublicId(100).length).toBeLessThanOrEqual(32);
  });

  it('genera identificadores distintos', () => {
    const ids = new Set(Array.from({ length: 50 }, () => generatePublicId()));
    expect(ids.size).toBeGreaterThan(45);
  });
});

describe('normalizePublicId', () => {
  it('pasa a minúsculas', () => {
    expect(normalizePublicId('ABC234')).toBe('abc234');
  });

  it('elimina espacios y símbolos', () => {
    expect(normalizePublicId(' ab-c 23 ')).toBe('abc23');
  });

  it('rechaza valores demasiado cortos', () => {
    expect(normalizePublicId('ab')).toBeNull();
  });

  it('rechaza valores demasiado largos', () => {
    expect(normalizePublicId('a'.repeat(40))).toBeNull();
  });

  it('rechaza una cadena vacía', () => {
    expect(normalizePublicId('   ')).toBeNull();
  });

  it('acepta un identificador de 4 caracteres', () => {
    expect(normalizePublicId('abcd')).toBe('abcd');
  });
});

describe('isValidPublicId', () => {
  it('acepta solo minúsculas y números', () => {
    expect(isValidPublicId('abc234')).toBe(true);
  });

  it('rechaza mayúsculas', () => {
    expect(isValidPublicId('ABC234')).toBe(false);
  });

  it('rechaza guiones', () => {
    expect(isValidPublicId('abc-234')).toBe(false);
  });

  it('rechaza longitudes fuera de rango', () => {
    expect(isValidPublicId('abc')).toBe(false);
    expect(isValidPublicId('a'.repeat(33))).toBe(false);
  });
});

describe('parseShareUrl', () => {
  it('extrae el identificador de una URL completa', () => {
    expect(parseShareUrl('https://bots.ejemplo.com/t/abc234')).toBe('abc234');
  });

  it('acepta la ruta relativa', () => {
    expect(parseShareUrl('/t/xyz789')).toBe('xyz789');
  });

  it('acepta el identificador suelto', () => {
    expect(parseShareUrl('abc234')).toBe('abc234');
  });

  it('ignora los parámetros de la URL', () => {
    expect(parseShareUrl('https://e.com/t/abc234?ref=x')).toBe('abc234');
  });

  it('devuelve null sin identificador válido', () => {
    expect(parseShareUrl('')).toBeNull();
    expect(parseShareUrl('https://e.com/otra')).toBeNull();
  });
});

describe('sharePath y shareUrl', () => {
  it('construye la ruta pública', () => {
    expect(sharePath('abc234')).toBe('/t/abc234');
  });

  it('construye la URL absoluta', () => {
    expect(shareUrl('https://bots.example', 'abc234')).toBe('https://bots.example/t/abc234');
  });

  it('no duplica la barra final', () => {
    expect(shareUrl('https://bots.example/', 'abc234')).toBe('https://bots.example/t/abc234');
  });
});

describe('isPubliclyVisible', () => {
  it('acepta un tag compartido con identificador', () => {
    expect(isPubliclyVisible({ shared: true, publicId: 'abc234', nsfw: false })).toBe(true);
  });

  it('rechaza un tag no compartido', () => {
    expect(isPubliclyVisible({ shared: false, publicId: 'abc234', nsfw: false })).toBe(false);
  });

  it('rechaza un tag sin identificador', () => {
    expect(isPubliclyVisible({ shared: true, publicId: null, nsfw: false })).toBe(false);
  });

  it('rechaza un tag marcado como NSFW', () => {
    expect(isPubliclyVisible({ shared: true, publicId: 'abc234', nsfw: true })).toBe(false);
  });

  it('rechaza un tag inexistente', () => {
    expect(isPubliclyVisible(null)).toBe(false);
  });
});

describe('previewContent', () => {
  it('deja intacto un texto corto', () => {
    expect(previewContent('Hola mundo')).toBe('Hola mundo');
  });

  it('colapsa los espacios', () => {
    expect(previewContent('Hola    mundo\n\tnuevo')).toBe('Hola mundo nuevo');
  });

  it('recorta el texto largo con puntos suspensivos', () => {
    const result = previewContent('a'.repeat(300), 50);
    expect(result).toHaveLength(50);
    expect(result.endsWith('…')).toBe(true);
  });

  it('recorta al límite exacto sin puntos suspensivos', () => {
    expect(previewContent('a'.repeat(50), 50)).toHaveLength(50);
  });
});
