import { describe, expect, it } from 'vitest';
import { generatePublicId, isPubliclyVisible, shareUrl } from '@betterbot/core';
import { registeredCommands } from '../src/commands';

describe('subcomandos de compartir tags', () => {
  const registered = registeredCommands();
  const tag = registered.find((command) => command.name === 'tag');

  function subcommand(name: string) {
    return (tag?.options ?? []).find((option) => option.name === name);
  }

  it('expone compartir y dejar-de-compartir', () => {
    const subs = (tag?.options ?? [])
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['borrar', 'compartir', 'crear', 'dejar-de-compartir', 'listar', 'ver']);
  });

  it('compartir pide el nombre del tag', () => {
    const option = (subcommand('compartir')?.options ?? []).find(
      (entry) => entry.name === 'nombre',
    );
    expect(option?.required).toBe(true);
  });

  it('dejar-de-compartir pide el nombre del tag', () => {
    const option = (subcommand('dejar-de-compartir')?.options ?? []).find(
      (entry) => entry.name === 'nombre',
    );
    expect(option?.required).toBe(true);
  });
});

describe('integración del compartir con la lógica de visibilidad', () => {
  it('un tag recién compartido queda visible', () => {
    const publicId = generatePublicId();
    expect(isPubliclyVisible({ shared: true, publicId, nsfw: false })).toBe(true);
  });

  it('un tag sin compartir no queda visible', () => {
    expect(isPubliclyVisible({ shared: false, publicId: null, nsfw: false })).toBe(false);
  });

  it('un tag NSFW no queda visible aunque se comparta', () => {
    expect(isPubliclyVisible({ shared: true, publicId: 'abc234', nsfw: true })).toBe(false);
  });

  it('la URL generada apunta a la ruta pública', () => {
    const publicId = generatePublicId();
    const url = shareUrl('https://bots.ejemplo.com', publicId);
    expect(url).toBe(`https://bots.ejemplo.com/t/${publicId}`);
    expect(url).toContain(publicId);
  });

  it('el identificador generado es válido para la ruta', () => {
    const publicId = generatePublicId();
    expect(publicId).toMatch(/^[a-z0-9]{4,32}$/);
  });
});
