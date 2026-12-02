import { describe, expect, it } from 'vitest';
import { parsePrefixInvocation } from '../src/content/prefix-tags';

describe('invocación de tags por prefijo', () => {
  it('separa el nombre del tag y sus argumentos', () => {
    expect(parsePrefixInvocation('!Reglas uno dos', ['!'])).toEqual({
      prefix: '!',
      name: 'reglas',
      args: 'uno dos',
    });
  });

  it('ignora mensajes sin prefijo o con el prefijo solo', () => {
    expect(parsePrefixInvocation('hola', ['!'])).toBeNull();
    expect(parsePrefixInvocation('!', ['!'])).toBeNull();
    expect(parsePrefixInvocation('! reglas', ['!'])).toBeNull();
  });

  it('prefiere el prefijo más largo', () => {
    expect(parsePrefixInvocation('!!faq', ['!', '!!'])?.name).toBe('faq');
    expect(parsePrefixInvocation('bb faq', ['bb '])?.name).toBe('faq');
  });

  it('no usa prefijos vacíos', () => {
    expect(parsePrefixInvocation('reglas', [''])).toBeNull();
  });
});
