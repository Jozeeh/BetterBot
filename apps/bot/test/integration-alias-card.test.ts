import { describe, expect, it } from 'vitest';
import { resolveCardStyle, resolveTagName } from '@betterbot/discord';

describe('integración de alias con la forma real de los datos', () => {
  it('resuelve un alias con la estructura que devuelve Prisma', () => {
    const tags = [
      {
        id: 't1',
        name: 'reglas',
        aliases: [{ name: 'normas' }, { name: 'rules' }],
      },
      { id: 't2', name: 'ayuda', aliases: [] },
    ];

    const lookup = tags.map((tag) => ({
      name: tag.name,
      aliases: tag.aliases.map((alias) => alias.name),
    }));

    expect(resolveTagName('normas', lookup)).toEqual({
      tagName: 'reglas',
      viaAlias: true,
    });
    expect(resolveTagName('reglas', lookup)).toEqual({
      tagName: 'reglas',
      viaAlias: false,
    });
    expect(resolveTagName('ayuda', lookup)).toEqual({
      tagName: 'ayuda',
      viaAlias: false,
    });
  });

  it('no resuelve un alias que apunta a un tag eliminado', () => {
    const lookup = [{ name: 'otro', aliases: [] }];
    expect(resolveTagName('normas', lookup)).toBeNull();
  });
});

describe('integración del estilo de tarjeta con la forma real', () => {
  it('hereda campo a campo entre usuario y servidor', () => {
    // Lo que devuelve Prisma: campos nulos para lo no configurado.
    const userCard = { background: 'https://u.png', color: null, accent: null, opacity: null };
    const serverCard = { background: null, color: 'aabbcc', accent: null, opacity: null };

    const style = resolveCardStyle(userCard, serverCard);

    expect(style.background).toBe('https://u.png');
    expect(style.color).toBe('aabbcc');
    expect(style.accent).toBe('#eef1f6');
    expect(style.opacity).toBe(100);
  });

  it('con solo la tarjeta del servidor la usa completa', () => {
    const style = resolveCardStyle(null, {
      background: 'https://s.png',
      color: '112233',
      accent: '445566',
      opacity: null,
    });

    expect(style.background).toBe('https://s.png');
    expect(style.color).toBe('112233');
    expect(style.accent).toBe('445566');
    expect(style.opacity).toBe(100);
  });

  it('la opacidad del usuario gana sobre la del servidor', () => {
    const style = resolveCardStyle({ opacity: 40 }, { opacity: 90 });
    expect(style.opacity).toBe(40);
  });
});
