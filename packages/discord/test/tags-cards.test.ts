import { describe, expect, it } from 'vitest';
import { resolveTagName, resolveCardStyle, normalizeHex, opacityToAlpha } from '../src/index';

describe('resolveTagName', () => {
  const tags = [
    { name: 'reglas', aliases: ['normas', 'rules'] },
    { name: 'normas-viejas', aliases: [] },
    { name: 'ayuda', aliases: [] },
  ];

  it('encuentra un tag por su nombre exacto', () => {
    expect(resolveTagName('reglas', tags)).toEqual({ tagName: 'reglas', viaAlias: false });
  });

  it('resuelve un alias al tag real', () => {
    expect(resolveTagName('normas', tags)).toEqual({ tagName: 'reglas', viaAlias: true });
  });

  it('el nombre del tag gana sobre un alias que coincide con otro nombre', () => {
    // «normas» es alias de reglas, pero existe el tag «normas-viejas», no «normas».
    expect(resolveTagName('normas-viejas', tags)).toEqual({
      tagName: 'normas-viejas',
      viaAlias: false,
    });
  });

  it('ignora mayúsculas y espacios', () => {
    expect(resolveTagName('  REGLAS  ', tags)).toEqual({ tagName: 'reglas', viaAlias: false });
  });

  it('resuelve alias sin distinguir mayúsculas', () => {
    expect(resolveTagName('RULES', tags)?.tagName).toBe('reglas');
  });

  it('devuelve null si no existe', () => {
    expect(resolveTagName('inexistente', tags)).toBeNull();
  });

  it('devuelve null con una cadena vacía', () => {
    expect(resolveTagName('   ', tags)).toBeNull();
  });

  it('devuelve null sin tags', () => {
    expect(resolveTagName('reglas', [])).toBeNull();
  });

  it('el segundo alias también resuelve', () => {
    expect(resolveTagName('rules', tags)?.tagName).toBe('reglas');
  });
});

describe('resolveCardStyle', () => {
  it('usa los valores del usuario cuando existen', () => {
    const style = resolveCardStyle(
      { background: 'https://u.png', color: 'ff0000', opacity: 50 },
      { background: 'https://s.png', color: '00ff00' },
    );
    expect(style.background).toBe('https://u.png');
    expect(style.color).toBe('ff0000');
    expect(style.opacity).toBe(50);
  });

  it('hereda del servidor lo que el usuario no define', () => {
    const style = resolveCardStyle(
      { background: 'https://u.png' },
      { background: 'https://s.png', color: '00ff00' },
    );
    expect(style.background).toBe('https://u.png');
    expect(style.color).toBe('00ff00');
  });

  it('usa los valores por defecto sin tarjetas', () => {
    const style = resolveCardStyle(null, null);
    expect(style.color).toBe('#5865f2');
    expect(style.accent).toBe('#eef1f6');
    expect(style.opacity).toBe(100);
    expect(style.background).toBeNull();
  });

  it('ignora cadenas vacías y usa el servidor', () => {
    const style = resolveCardStyle({ color: '' }, { color: 'abcdef' });
    expect(style.color).toBe('abcdef');
  });

  it('ignora valores nulos', () => {
    const style = resolveCardStyle({ color: null }, { color: '123456' });
    expect(style.color).toBe('123456');
  });
});

describe('normalizeHex', () => {
  it('deja un hex válido con almohadilla', () => {
    expect(normalizeHex('#ff0000', '#000000')).toBe('#ff0000');
  });

  it('añade la almohadilla', () => {
    expect(normalizeHex('ff0000', '#000000')).toBe('#ff0000');
  });

  it('usa el valor por defecto con un hex inválido', () => {
    expect(normalizeHex('zzz', '#123456')).toBe('#123456');
  });

  it('usa el valor por defecto con nulo', () => {
    expect(normalizeHex(null, '#123456')).toBe('#123456');
  });
});

describe('opacityToAlpha', () => {
  it('convierte 100 a alfa completo', () => {
    expect(opacityToAlpha(100)).toBe(1);
  });

  it('convierte 50 a medio alfa', () => {
    expect(opacityToAlpha(50)).toBe(0.5);
  });

  it('convierte 0 a transparente', () => {
    expect(opacityToAlpha(0)).toBe(0);
  });

  it('recorta valores fuera de rango', () => {
    expect(opacityToAlpha(150)).toBe(1);
    expect(opacityToAlpha(-10)).toBe(0);
  });

  it('usa alfa completo sin valor', () => {
    expect(opacityToAlpha(null)).toBe(1);
  });
});
