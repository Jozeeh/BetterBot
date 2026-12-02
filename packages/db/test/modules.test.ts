import { describe, expect, it, vi } from 'vitest';
import {
  GUILD_MODULE_KEYS,
  createModuleGate,
  isAlwaysEnabled,
  isGuildModuleKey,
  type ModuleGateLoaders,
} from '../src/modules';

function setup(settings: Record<string, boolean | null> = {}) {
  let clock = 1_000;
  const loaders: ModuleGateLoaders = {
    loadSetting: vi.fn(
      async (botId, guildId, module) => settings[`${botId}:${guildId}:${module}`] ?? null,
    ),
    loadEnabledGuilds: vi.fn(async () => ['g1']),
  };
  const gate = createModuleGate(loaders, { ttlMs: 10_000, now: () => clock });
  return {
    gate,
    loaders,
    advance(ms: number) {
      clock += ms;
    },
  };
}

describe('catálogo de módulos', () => {
  it('reconoce las claves de módulo', () => {
    expect(isGuildModuleKey('levels')).toBe(true);
    expect(isGuildModuleKey('setup')).toBe(false);
    expect(new Set(GUILD_MODULE_KEYS).size).toBe(GUILD_MODULE_KEYS.length);
  });

  it('deja todos los módulos como desactivables', () => {
    for (const key of GUILD_MODULE_KEYS) {
      expect(isAlwaysEnabled(key)).toBe(false);
    }
  });
});

describe('isModuleEnabled', () => {
  it('trata la ausencia de fila como desactivado', async () => {
    const { gate } = setup();
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(false);
  });

  it('respeta el valor guardado', async () => {
    const { gate } = setup({ 'b1:g1:levels': true, 'b1:g1:tags': false });
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(true);
    await expect(gate.isEnabled('b1', 'g1', 'tags')).resolves.toBe(false);
  });

  it('consulta la base de datos para la moderación como cualquier otro módulo', async () => {
    const first = setup();
    await expect(first.gate.isEnabled('b1', 'g1', 'moderation')).resolves.toBe(false);
    expect(first.loaders.loadSetting).toHaveBeenCalledWith('b1', 'g1', 'moderation');

    const second = setup({ 'b1:g1:moderation': true });
    await expect(second.gate.isEnabled('b1', 'g1', 'moderation')).resolves.toBe(true);
  });

  it('separa la caché por bot, servidor y módulo', async () => {
    const { gate } = setup({ 'b1:g1:levels': true });
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(true);
    await expect(gate.isEnabled('b2', 'g1', 'levels')).resolves.toBe(false);
    await expect(gate.isEnabled('b1', 'g2', 'levels')).resolves.toBe(false);
  });

  it('reutiliza el resultado durante la caducidad, también en llamadas simultáneas', async () => {
    const { gate, loaders, advance } = setup({ 'b1:g1:levels': true });
    await Promise.all([
      gate.isEnabled('b1', 'g1', 'levels'),
      gate.isEnabled('b1', 'g1', 'levels'),
      gate.isEnabled('b1', 'g1', 'levels'),
    ]);
    advance(9_000);
    await gate.isEnabled('b1', 'g1', 'levels');
    expect(loaders.loadSetting).toHaveBeenCalledTimes(1);

    advance(2_000);
    await gate.isEnabled('b1', 'g1', 'levels');
    expect(loaders.loadSetting).toHaveBeenCalledTimes(2);
  });

  it('vuelve a consultar tras invalidar el servidor', async () => {
    const settings: Record<string, boolean | null> = { 'b1:g1:levels': true };
    const { gate } = setup(settings);
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(true);

    settings['b1:g1:levels'] = false;
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(true);

    gate.invalidate('b1', 'g1');
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(false);
  });

  it('no cachea los errores de consulta', async () => {
    const { gate, loaders } = setup();
    vi.mocked(loaders.loadSetting).mockRejectedValueOnce(new Error('caída'));
    await expect(gate.isEnabled('b1', 'g1', 'levels')).rejects.toThrow('caída');
    await expect(gate.isEnabled('b1', 'g1', 'levels')).resolves.toBe(false);
  });
});

describe('enabledGuildIds', () => {
  it('cachea la lista de servidores activos por bot y módulo', async () => {
    const { gate, loaders, advance } = setup();
    await expect(gate.enabledGuildIds('b1', 'feeds')).resolves.toEqual(['g1']);
    await gate.enabledGuildIds('b1', 'feeds');
    expect(loaders.loadEnabledGuilds).toHaveBeenCalledTimes(1);

    await gate.enabledGuildIds(null, 'feeds');
    expect(loaders.loadEnabledGuilds).toHaveBeenCalledTimes(2);

    advance(11_000);
    await gate.enabledGuildIds('b1', 'feeds');
    expect(loaders.loadEnabledGuilds).toHaveBeenCalledTimes(3);
  });
});
