import { describe, expect, it } from 'vitest';
import {
  buildInviteUrl,
  calculatePermissions,
  DiscordLimits,
  commands,
  commandsByCategory,
  getCommand,
} from '../src/index';

describe('permisos', () => {
  it('combina los bits en un único valor', () => {
    const permissions = calculatePermissions([1n, 2n, 4n]);
    expect(permissions).toBe('7');
  });

  it('genera un enlace de invitación con los permisos indicados', () => {
    const url = buildInviteUrl('123456789', [1n << 10n]);
    expect(url).toContain('client_id=123456789');
    expect(url).toContain('scope=bot+applications.commands');
    expect(url).toContain('permissions=1024');
  });
});

describe('límites de Discord', () => {
  it('expone los límites que condicionan la interfaz', () => {
    expect(DiscordLimits.messageContent).toBe(2000);
    expect(DiscordLimits.reactionsPerMessage).toBe(20);
    expect(DiscordLimits.embedFields).toBe(25);
  });
});

describe('catálogo de comandos', () => {
  it('no contiene nombres duplicados', () => {
    const names = commands.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('encuentra un comando por su nombre', () => {
    expect(getCommand('ban')?.category).toBe('moderation');
  });

  it('devuelve undefined para un comando inexistente', () => {
    expect(getCommand('inexistente')).toBeUndefined();
  });

  it('agrupa los comandos por categoría', () => {
    const grouped = commandsByCategory();
    expect(grouped.get('moderation')?.length).toBeGreaterThan(0);
  });
});
