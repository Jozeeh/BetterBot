import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { moderationCommands } from '../src/moderation/commands';
import { registeredCommands } from '../src/commands';

describe('registro de comandos del bot', () => {
  it('registra los comandos de moderación con opciones válidas', () => {
    const moderation = moderationCommands();
    expect(moderation.length).toBeGreaterThan(0);

    for (const command of moderation) {
      expect(command.name).toMatch(/^[a-z0-9-]{1,32}$/);
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.description.length).toBeLessThanOrEqual(100);
    }
  });

  it('incluye una opción de miembro en los comandos que la necesitan', () => {
    const moderation = moderationCommands();
    const withTarget = moderation.filter((command) =>
      ['ban', 'kick', 'timeout', 'warn', 'warns'].includes(command.name),
    );

    expect(withTarget.length).toBe(5);

    for (const command of withTarget) {
      const options = command.options ?? [];
      const member = options.find((option) => option.name === 'miembro');
      expect(member, `${command.name} debe tener la opción miembro`).toBeDefined();
      expect(member?.required).toBe(true);
    }
  });

  it('no registra comandos sin implementar', () => {
    const registered = registeredCommands().map((command) => command.name);
    const implemented = commands.filter((command) => command.implemented).map((c) => c.name);

    expect(registered.sort()).toEqual(implemented.sort());
  });

  it('no duplica nombres de comando', () => {
    const names = registeredCommands().map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('respeta el límite de 100 comandos por aplicación', () => {
    expect(registeredCommands().length).toBeLessThanOrEqual(100);
  });
});
