import { describe, expect, it } from 'vitest';
import { commands } from '@betterbot/discord';
import { registeredCommands } from '../src/commands';
import { moderationCommands } from '../src/moderation/commands';

describe('comandos de moderación', () => {
  const registered = registeredCommands();
  const byName = new Map(registered.map((command) => [command.name, command]));

  it('registra los comandos de moderación añadidos', () => {
    for (const name of [
      'untimeout',
      'softban',
      'tempban',
      'massban',
      'report',
      'lockdown',
      'unlock',
      'notes',
    ]) {
      expect(byName.has(name), `falta el comando ${name}`).toBe(true);
    }
  });

  it('moderationCommands incluye untimeout', () => {
    const names = moderationCommands().map((command) => command.name);
    expect(names).toContain('untimeout');
  });

  it('los nuevos comandos tienen la opción miembro cuando la necesitan', () => {
    for (const name of ['untimeout', 'softban', 'tempban']) {
      const options = byName.get(name)?.options ?? [];
      const member = options.find((option) => option.name === 'miembro');
      expect(member, `${name} debe pedir miembro`).toBeDefined();
      expect(member?.required).toBe(true);
    }
  });

  it('tempban exige duración', () => {
    const options = byName.get('tempban')?.options ?? [];
    const duration = options.find((option) => option.name === 'duracion');
    expect(duration?.required).toBe(true);
  });

  it('lockdown y unlock son comandos de administración', () => {
    for (const name of ['lockdown', 'unlock', 'notes', 'softban', 'tempban', 'massban']) {
      expect(byName.get(name)?.default_member_permissions).toBe('0');
    }
  });

  it('notes expone las tres subcomandos', () => {
    const options = byName.get('notes')?.options ?? [];
    const subs = options
      .filter((option) => option.type === 1)
      .map((option) => option.name)
      .sort();
    expect(subs).toEqual(['añadir', 'limpiar', 'ver']);
  });

  it('sigue coincidiendo con el catálogo implementado', () => {
    const names = registered.map((command) => command.name).sort();
    const implemented = commands
      .filter((command) => command.implemented)
      .map((command) => command.name)
      .sort();
    expect(names).toEqual(implemented);
  });

  it('no supera el límite de Discord', () => {
    expect(registered.length).toBeLessThanOrEqual(100);
  });
});
