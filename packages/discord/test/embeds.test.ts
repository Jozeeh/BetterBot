import { describe, expect, it } from 'vitest';
import {
  validateEmbed,
  countEmbedCharacters,
  toColorNumber,
  toColorHex,
  toDiscordEmbed,
  parseEmbedJson,
} from '../src/index';

describe('validateEmbed', () => {
  it('acepta un embed mínimo válido', () => {
    const result = validateEmbed({ title: 'Hola' });
    expect(result.ok).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('rechaza un embed vacío', () => {
    const result = validateEmbed({});
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'content')).toBe(true);
  });

  it('rechaza un título demasiado largo', () => {
    const result = validateEmbed({ title: 'a'.repeat(257) });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'title')).toBe(true);
  });

  it('acepta un título en el límite', () => {
    expect(validateEmbed({ title: 'a'.repeat(256) }).ok).toBe(true);
  });

  it('rechaza una descripción demasiado larga', () => {
    const result = validateEmbed({ description: 'a'.repeat(4097) });
    expect(result.issues.some((issue) => issue.path === 'description')).toBe(true);
  });

  it('rechaza más de 25 campos', () => {
    const fields = Array.from({ length: 26 }, (_, index) => ({
      name: `Campo ${index}`,
      value: 'valor',
    }));
    const result = validateEmbed({ fields });
    expect(result.issues.some((issue) => issue.path === 'fields')).toBe(true);
  });

  it('rechaza un campo sin nombre', () => {
    const result = validateEmbed({ fields: [{ name: '', value: 'x' }] });
    expect(result.issues.some((issue) => issue.path === 'fields.0.name')).toBe(true);
  });

  it('rechaza un campo sin valor', () => {
    const result = validateEmbed({ fields: [{ name: 'a', value: '  ' }] });
    expect(result.issues.some((issue) => issue.path === 'fields.0.value')).toBe(true);
  });

  it('rechaza un valor de campo demasiado largo', () => {
    const result = validateEmbed({ fields: [{ name: 'a', value: 'x'.repeat(1025) }] });
    expect(result.issues.some((issue) => issue.path === 'fields.0.value')).toBe(true);
  });

  it('rechaza un pie demasiado largo', () => {
    const result = validateEmbed({ footer: { text: 'x'.repeat(2049) } });
    expect(result.issues.some((issue) => issue.path === 'footer.text')).toBe(true);
  });

  it('rechaza un color no hexadecimal', () => {
    const result = validateEmbed({ title: 'x', color: 'azul' });
    expect(result.issues.some((issue) => issue.path === 'color')).toBe(true);
  });

  it('acepta un color hexadecimal con y sin almohadilla', () => {
    expect(validateEmbed({ title: 'x', color: '5865f2' }).ok).toBe(true);
    expect(validateEmbed({ title: 'x', color: '#5865f2' }).ok).toBe(true);
  });

  it('rechaza una URL de imagen inválida', () => {
    const result = validateEmbed({ title: 'x', image: 'no-es-url' });
    expect(result.issues.some((issue) => issue.path === 'image')).toBe(true);
  });

  it('acepta una imagen con https', () => {
    expect(validateEmbed({ title: 'x', image: 'https://e.com/a.png' }).ok).toBe(true);
  });

  it('rechaza un embed que supera los 6000 caracteres', () => {
    const fields = Array.from({ length: 7 }, (_, index) => ({
      name: `Campo ${index}`,
      value: 'x'.repeat(900),
    }));
    const result = validateEmbed({ fields });
    expect(result.issues.some((issue) => issue.path === 'total')).toBe(true);
    expect(result.characters).toBeGreaterThan(6000);
  });

  it('acumula todos los problemas a la vez', () => {
    const result = validateEmbed({
      title: 'a'.repeat(300),
      description: 'b'.repeat(5000),
      color: 'nope',
    });
    expect(result.issues.length).toBeGreaterThanOrEqual(3);
  });
});

describe('countEmbedCharacters', () => {
  it('suma título y descripción', () => {
    expect(countEmbedCharacters({ title: 'hola', description: 'mundo' })).toBe(9);
  });

  it('suma campos, autor y pie', () => {
    const total = countEmbedCharacters({
      title: 'a',
      author: { name: 'bb' },
      footer: { text: 'ccc' },
      fields: [{ name: 'dddd', value: 'eeeee' }],
    });
    expect(total).toBe(1 + 2 + 3 + 4 + 5);
  });

  it('no cuenta las URLs', () => {
    expect(countEmbedCharacters({ title: 'a', image: 'https://ejemplo.com/muy-larga.png' })).toBe(
      1,
    );
  });

  it('devuelve cero para un embed vacío', () => {
    expect(countEmbedCharacters({})).toBe(0);
  });
});

describe('toColorNumber', () => {
  it('convierte un hex a número', () => {
    expect(toColorNumber('5865f2')).toBe(0x5865f2);
  });

  it('acepta el hex con almohadilla', () => {
    expect(toColorNumber('#5865f2')).toBe(0x5865f2);
  });

  it('devuelve null con un valor inválido', () => {
    expect(toColorNumber('azul')).toBeNull();
  });

  it('devuelve null con vacío', () => {
    expect(toColorNumber('')).toBeNull();
  });

  it('acota los números fuera de rango', () => {
    expect(toColorNumber(0x1ffffff)).toBe(0xffffff);
  });
});

describe('toColorHex', () => {
  it('convierte un número a hex', () => {
    expect(toColorHex(0x5865f2)).toBe('#5865f2');
  });

  it('rellena con ceros', () => {
    expect(toColorHex(0x1)).toBe('#000001');
  });

  it('devuelve null sin valor', () => {
    expect(toColorHex(null)).toBeNull();
  });
});

describe('toDiscordEmbed', () => {
  it('usa las claves de la API', () => {
    const embed = toDiscordEmbed({
      title: 'Título',
      description: 'Descripción',
      color: '5865f2',
      footer: { text: 'pie', iconUrl: 'https://e.com/i.png' },
    });

    expect(embed.title).toBe('Título');
    expect(embed.color).toBe(0x5865f2);
    expect(embed.footer).toEqual({ text: 'pie', icon_url: 'https://e.com/i.png' });
  });

  it('descarta los campos vacíos', () => {
    const embed = toDiscordEmbed({
      title: '   ',
      description: 'ok',
      fields: [{ name: 'a', value: '' }],
    });
    expect(embed.title).toBeUndefined();
    expect(embed.fields).toBeUndefined();
  });

  it('convierte imagen y miniatura a objetos url', () => {
    const embed = toDiscordEmbed({
      title: 'x',
      image: 'https://e.com/a.png',
      thumbnail: 'https://e.com/t.png',
    });
    expect(embed.image).toEqual({ url: 'https://e.com/a.png' });
    expect(embed.thumbnail).toEqual({ url: 'https://e.com/t.png' });
  });

  it('marca los campos en línea', () => {
    const embed = toDiscordEmbed({
      fields: [{ name: 'a', value: 'b', inline: true }],
    });
    expect(embed.fields).toEqual([{ name: 'a', value: 'b', inline: true }]);
  });
});

describe('parseEmbedJson', () => {
  it('acepta un objeto de embed', () => {
    const result = parseEmbedJson('{"title":"Hola","description":"Mundo"}');
    expect(result.ok).toBe(true);
    expect(result.draft?.title).toBe('Hola');
  });

  it('acepta un mensaje con arreglo embeds', () => {
    const result = parseEmbedJson('{"embeds":[{"title":"Uno"}]}');
    expect(result.draft?.title).toBe('Uno');
  });

  it('convierte el color numérico a hex', () => {
    // 5793266 es 0x5865f2 en decimal.
    const result = parseEmbedJson('{"color":5793266}');
    expect(result.draft?.color).toBe('#5865f2');
  });

  it('lee los campos con inline', () => {
    const result = parseEmbedJson('{"fields":[{"name":"a","value":"b","inline":true}]}');
    expect(result.draft?.fields?.[0]).toEqual({ name: 'a', value: 'b', inline: true });
  });

  it('lee las URL de imagen en formato objeto', () => {
    const result = parseEmbedJson('{"image":{"url":"https://e.com/a.png"}}');
    expect(result.draft?.image).toBe('https://e.com/a.png');
  });

  it('rechaza un JSON inválido', () => {
    const result = parseEmbedJson('{ no es json');
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rechaza un valor que no es objeto', () => {
    expect(parseEmbedJson('"texto"').ok).toBe(false);
    expect(parseEmbedJson('123').ok).toBe(false);
  });

  it('rechaza un arreglo embeds vacío', () => {
    expect(parseEmbedJson('{"embeds":[]}').ok).toBe(false);
  });
});
