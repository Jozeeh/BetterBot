import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { registeredCommands } from '../src/commands';
import { infoCommands } from '../src/info/commands';

describe('comandos de información', () => {
  const registered = registeredCommands();
  const byName = new Map(registered.map((command) => [command.name, command]));

  it('registra todos los comandos de información', () => {
    for (const name of ['members', 'avatars', 'serverinfo', 'charinfo', 'permissions']) {
      expect(byName.has(name), `falta ${name}`).toBe(true);
    }
  });

  it('members expone los criterios de listado', () => {
    const sub = (byName.get('members')?.options ?? []).find(
      (option) => option.name === 'informacion',
    );
    const type = (sub?.options ?? []).find((option) => option.name === 'tipo');
    const values = (type?.choices ?? []).map((choice) => choice.value);

    expect(values.sort()).toEqual([
      'joinfirst',
      'joinlast',
      'newusers',
      'oldest',
      'oldusers',
      'youngest',
    ]);
  });

  it('members tiene el subcomando de puesto', () => {
    const subs = (byName.get('members')?.options ?? [])
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['informacion', 'puesto']);
  });

  it('permissions distingue miembro y bot', () => {
    const subs = (byName.get('permissions')?.options ?? [])
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['bot', 'miembro']);
  });

  it('charinfo exige el texto', () => {
    const text = (byName.get('charinfo')?.options ?? []).find((option) => option.name === 'texto');
    expect(text?.required).toBe(true);
  });

  it('avatars acepta el indicador global', () => {
    const global = (byName.get('avatars')?.options ?? []).find(
      (option) => option.name === 'global',
    );
    expect(global?.type).toBe(5);
  });

  it('infoCommands genera cinco comandos', () => {
    expect(infoCommands()).toHaveLength(5);
  });

  it('los comandos de información son públicos', () => {
    for (const name of ['members', 'avatars', 'serverinfo', 'charinfo', 'permissions']) {
      expect(byName.get(name)?.default_member_permissions ?? null).toBeNull();
    }
  });

  it('sigue coincidiendo con el catálogo implementado', () => {
    const names = registered.map((command) => command.name).sort();
    const implemented = commands
      .filter((command) => command.implemented)
      .map((command) => command.name)
      .sort();
    expect(names).toEqual(implemented);
  });

  it('no hay duplicados y no se supera el límite', () => {
    const names = registered.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeLessThanOrEqual(100);
  });
});
