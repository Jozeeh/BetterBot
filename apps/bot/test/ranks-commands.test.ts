import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { registeredCommands } from '../src/commands';
import { rankCommands, bulkRoleCommands } from '../src/roles/rank-commands';

describe('comandos de rangos y roles masivos', () => {
  const registered = registeredCommands();
  const byName = new Map(registered.map((command) => [command.name, command]));

  it('registra el comando rank', () => {
    expect(byName.has('rank')).toBe(true);
  });

  it('registra el comando roles', () => {
    expect(byName.has('roles')).toBe(true);
  });

  it('rank expone sus subcomandos', () => {
    const subs = (byName.get('rank')?.options ?? [])
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['asignar', 'listar', 'quitar', 'registrar', 'ver']);
  });

  it('roles expone añadir y quitar', () => {
    const subs = (byName.get('roles')?.options ?? [])
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['añadir', 'quitar']);
  });

  it('roles incluye los objetivos de selección', () => {
    const sub = (byName.get('roles')?.options ?? []).find((option) => option.name === 'añadir');
    const target = (sub?.options ?? []).find((option) => option.name === 'objetivo');
    const values = (target?.choices ?? []).map((choice) => choice.value);
    expect(values.sort()).toEqual(['all', 'bots', 'humans', 'in']);
  });

  it('rank y roles son comandos de administración', () => {
    expect(byName.get('rank')?.default_member_permissions).toBe('0');
    expect(byName.get('roles')?.default_member_permissions).toBe('0');
  });

  it('nivel reemplaza al antiguo rank de niveles', () => {
    expect(byName.has('nivel')).toBe(true);
  });

  it('no hay duplicados en el registro', () => {
    const names = registered.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('coincide con el catálogo implementado', () => {
    const names = registered.map((command) => command.name).sort();
    const implemented = commands
      .filter((command) => command.implemented)
      .map((command) => command.name)
      .sort();
    expect(names).toEqual(implemented);
  });

  it('rankCommands y bulkRoleCommands generan un comando cada uno', () => {
    expect(rankCommands()).toHaveLength(1);
    expect(bulkRoleCommands()).toHaveLength(1);
  });
});
