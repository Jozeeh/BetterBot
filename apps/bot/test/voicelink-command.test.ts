import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { registeredCommands } from '../src/commands';
import { voiceLinkCommands } from '../src/utilities/voicelink-commands';

describe('comando de enlace de voz', () => {
  const registered = registeredCommands();
  const byName = new Map(registered.map((command) => [command.name, command]));

  it('registra el comando voicelink', () => {
    expect(byName.has('voicelink')).toBe(true);
  });

  it('expone los tres subcomandos', () => {
    const subs = (byName.get('voicelink')?.options ?? [])
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['añadir', 'listar', 'quitar']);
  });

  it('añadir pide canal y rol', () => {
    const add = (byName.get('voicelink')?.options ?? []).find((option) => option.name === 'añadir');
    const names = (add?.options ?? []).map((option) => option.name).sort();
    expect(names).toEqual(['canal', 'rol']);
    expect((add?.options ?? []).every((option) => option.required)).toBe(true);
  });

  it('es un comando de administración', () => {
    expect(byName.get('voicelink')?.default_member_permissions).toBe('0');
  });

  it('voiceLinkCommands genera un comando', () => {
    expect(voiceLinkCommands()).toHaveLength(1);
  });

  it('sigue coincidiendo con el catálogo implementado', () => {
    const names = registered.map((command) => command.name).sort();
    const implemented = commands
      .filter((command) => command.implemented)
      .map((command) => command.name)
      .sort();
    expect(names).toEqual(implemented);
  });

  it('no hay duplicados', () => {
    const names = registered.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
