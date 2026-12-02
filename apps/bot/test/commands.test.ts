import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { registeredCommands } from '../src/commands';

const registered = registeredCommands();
const byName = new Map(registered.map((command) => [command.name, command]));

describe('registro de comandos del bot', () => {
  it('registra exactamente los comandos marcados como implementados', () => {
    const names = registered.map((command) => command.name).sort();
    const implemented = commands
      .filter((command) => command.implemented)
      .map((command) => command.name)
      .sort();
    expect(names).toEqual(implemented);
  });

  it('no registra comandos sin implementar', () => {
    const notImplemented = commands
      .filter((command) => !command.implemented)
      .map((command) => command.name);
    for (const name of notImplemented) {
      expect(byName.has(name), `${name} no debería registrarse`).toBe(false);
    }
  });

  it('no duplica nombres de comando', () => {
    const names = registered.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('respeta el límite de 100 comandos por aplicación', () => {
    expect(registered.length).toBeLessThanOrEqual(100);
  });

  it('los comandos de moderación tienen opciones válidas', () => {
    for (const name of ['ban', 'kick', 'timeout', 'warn', 'warns', 'purge']) {
      const command = byName.get(name);
      expect(command, `falta ${name}`).toBeDefined();
      expect(command?.description.length).toBeGreaterThan(0);
    }
  });

  it('los comandos de moderación que actúan sobre un miembro lo exigen', () => {
    for (const name of ['ban', 'kick', 'timeout', 'warn', 'warns']) {
      const options = byName.get(name)?.options ?? [];
      const member = options.find((option) => option.name === 'miembro');
      expect(member, `${name} debe tener la opción miembro`).toBeDefined();
      expect(member?.required).toBe(true);
    }
  });

  it('los comandos de administración restringen su uso', () => {
    for (const name of ['autorole', 'timedrole', 'temprole', 'level', 'log', 'prefix']) {
      const command = byName.get(name);
      expect(command, `falta ${name}`).toBeDefined();
      expect(command?.default_member_permissions).toBe('0');
    }
  });

  it('todos los comandos cumplen el formato de Discord', () => {
    for (const command of registered) {
      expect(command.name).toMatch(/^[a-z0-9-]{1,32}$/);
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.description.length).toBeLessThanOrEqual(100);
    }
  });
});
