import { describe, expect, it, vi } from 'vitest';
import { GUILD_MODULE_KEYS } from '@betterbot/db/modules';
import { registeredCommands } from '../src/commands';
import {
  COMMAND_MODULES,
  UNGATED_COMMANDS,
  disabledModuleMessage,
  ensureCommandModule,
  ensureModuleEnabled,
  moduleForComponent,
} from '../src/modules';

function interaction(commandName: string, guildId: string | null = '999999999999999999') {
  return { commandName, guildId, reply: vi.fn(async () => undefined) } as never as Parameters<
    typeof ensureCommandModule
  >[1] & { reply: ReturnType<typeof vi.fn> };
}

describe('clasificación de comandos por módulo', () => {
  const names = registeredCommands().map((command) => command.name);

  it('cada comando registrado pertenece a un módulo o es básico', () => {
    for (const name of names) {
      const mapped = name in COMMAND_MODULES;
      const ungated = UNGATED_COMMANDS.has(name);
      expect(mapped !== ungated, name).toBe(true);
    }
  });

  it('no clasifica comandos que no existen', () => {
    for (const name of [...Object.keys(COMMAND_MODULES), ...UNGATED_COMMANDS]) {
      expect(names, name).toContain(name);
    }
  });

  it('solo usa claves de módulo conocidas', () => {
    for (const module of Object.values(COMMAND_MODULES)) {
      expect(GUILD_MODULE_KEYS).toContain(module);
    }
  });
});

describe('ejecución de comandos de módulos desactivados', () => {
  it('responde con un aviso efímero y no ejecuta el comando', async () => {
    const check = vi.fn(async () => false);
    const target = interaction('nivel');

    await expect(ensureCommandModule('bot1', target, check)).resolves.toBe(false);
    expect(check).toHaveBeenCalledWith('bot1', '999999999999999999', 'levels');
    expect(target.reply).toHaveBeenCalledWith(
      expect.objectContaining({ ephemeral: true, content: expect.stringContaining('Niveles') }),
    );
  });

  it('deja pasar los comandos de módulos activos sin responder', async () => {
    const target = interaction('tag');
    await expect(ensureCommandModule('bot1', target, async () => true)).resolves.toBe(true);
    expect(target.reply).not.toHaveBeenCalled();
  });

  it('no consulta el estado de los comandos básicos', async () => {
    const check = vi.fn(async () => false);
    await expect(ensureCommandModule('bot1', interaction('help'), check)).resolves.toBe(true);
    await expect(ensureCommandModule('bot1', interaction('config'), check)).resolves.toBe(true);
    expect(check).not.toHaveBeenCalled();
  });

  it('no filtra fuera de un servidor', async () => {
    const check = vi.fn(async () => false);
    await expect(ensureCommandModule('bot1', interaction('tag', null), check)).resolves.toBe(true);
    expect(check).not.toHaveBeenCalled();
  });

  it('aplica el módulo de los botones según su prefijo', async () => {
    expect(moduleForComponent('poll:abc:1')).toBe('polls');
    expect(moduleForComponent('giveaway:abc')).toBe('utilities');
    expect(moduleForComponent('suggestion-decide:abc::approved')).toBe('suggestions');
    expect(moduleForComponent('otro:abc')).toBeNull();

    const target = interaction('');
    await expect(
      ensureModuleEnabled('bot1', target, moduleForComponent('poll:abc:1'), async () => false),
    ).resolves.toBe(false);
    expect(target.reply).toHaveBeenCalledTimes(1);
  });
});

describe('mensaje de módulo desactivado', () => {
  it('indica dónde activarlo en el panel', () => {
    expect(disabledModuleMessage('b1', 'g1', 'tags', 'https://panel.ejemplo.com/')).toBe(
      'El módulo **Tags y triggers** está desactivado en este servidor. Un administrador puede activarlo en https://panel.ejemplo.com/dashboard/b1/g/g1/modules.',
    );
  });

  it('remite a la sección Módulos si no hay dirección pública', () => {
    expect(disabledModuleMessage('b1', 'g1', 'polls', '')).toContain(
      'la sección Módulos del panel',
    );
  });
});
