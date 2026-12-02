import { describe, expect, it } from 'vitest';
import { HighlightEvents } from '../src/utilities/highlights';
import { shouldRepublish } from '../src/utilities/sticky';
import { applySocialTemplate } from '../src/feeds/social';

describe('destacados por palabra', () => {
  it('detecta la palabra como término completo', () => {
    expect(HighlightEvents.matches('esto es un anuncio importante', 'anuncio')).toBe(true);
  });

  it('ignora mayúsculas y minúsculas', () => {
    expect(HighlightEvents.matches('Hay un ANUNCIO nuevo', 'anuncio')).toBe(true);
  });

  it('no coincide con parte de otra palabra', () => {
    expect(HighlightEvents.matches('los anuncios son útiles', 'anuncio')).toBe(false);
  });

  it('detecta la palabra al inicio del texto', () => {
    expect(HighlightEvents.matches('anuncio importante', 'anuncio')).toBe(true);
  });

  it('detecta la palabra al final del texto', () => {
    expect(HighlightEvents.matches('este es el anuncio', 'anuncio')).toBe(true);
  });

  it('escapa caracteres especiales del término', () => {
    expect(HighlightEvents.matches('busco C++ avanzado', 'C++')).toBe(true);
  });

  it('no falla con un término con paréntesis', () => {
    expect(() => HighlightEvents.matches('texto', '(a)')).not.toThrow();
  });
});

describe('republicación de mensajes fijados', () => {
  it('publica la primera vez', () => {
    expect(shouldRepublish(null, new Date(), 3600)).toBe(true);
  });

  it('no republica antes del intervalo', () => {
    const updated = new Date(Date.now() - 60_000);
    expect(shouldRepublish('msg-1', updated, 3600)).toBe(false);
  });

  it('republica al cumplirse el intervalo', () => {
    const updated = new Date(Date.now() - 7200_000);
    expect(shouldRepublish('msg-1', updated, 3600)).toBe(true);
  });

  it('respeta intervalos cortos', () => {
    const updated = new Date(Date.now() - 400_000);
    expect(shouldRepublish('msg-1', updated, 300)).toBe(true);
    expect(shouldRepublish('msg-1', new Date(), 300)).toBe(false);
  });
});

describe('plantillas de alertas sociales', () => {
  it('sustituye las variables disponibles', () => {
    const content = applySocialTemplate('{name} está jugando a {game}', {
      name: 'Ana',
      game: 'Minecraft',
    });
    expect(content).toBe('Ana está jugando a Minecraft');
  });

  it('sustituye título y URL de vídeo', () => {
    const content = applySocialTemplate('Nuevo vídeo: {title} {url}', {
      title: 'Tutorial',
      url: 'https://youtube.com/watch?v=1',
    });
    expect(content).toBe('Nuevo vídeo: Tutorial https://youtube.com/watch?v=1');
  });

  it('deja intactas las variables desconocidas', () => {
    expect(applySocialTemplate('{desconocida}', {})).toBe('{desconocida}');
  });

  it('recorta la salida a 1900 caracteres', () => {
    const content = applySocialTemplate('{title}', { title: 'a'.repeat(3000) });
    expect(content.length).toBe(1900);
  });
});
