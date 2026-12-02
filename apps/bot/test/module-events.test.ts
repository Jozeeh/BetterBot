import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ enabled: false }));

vi.mock('@betterbot/db/modules', async (importOriginal) => {
  const original = await importOriginal<typeof import('@betterbot/db/modules')>();
  return {
    ...original,
    isModuleEnabled: vi.fn(async () => state.enabled),
  };
});

vi.mock('@betterbot/db/client', () => {
  const model = () => ({
    findFirst: vi.fn(async () => null),
    findUnique: vi.fn(async () => null),
    findMany: vi.fn(async () => []),
  });
  return {
    prisma: {
      guild: model(),
      greetingConfig: model(),
      logConfig: model(),
      trigger: model(),
      highlight: model(),
      voiceLink: model(),
      starboardConfig: model(),
      moduleSetting: model(),
      automodRule: model(),
      automodFilter: model(),
      automodHoneypot: model(),
    },
  };
});

const { prisma } = await import('@betterbot/db/client');
const { isModuleEnabled } = await import('@betterbot/db/modules');
const { AutomodDetector } = await import('../src/automod/detector');
const { TriggerEvents } = await import('../src/content/triggers');
const { LevelEvents } = await import('../src/levels/events');
const { HighlightEvents } = await import('../src/utilities/highlights');
const { GreetingEvents } = await import('../src/welcome/events');
const { LogEvents } = await import('../src/logging/events');
const { StarboardEvents } = await import('../src/starboard/events');

const GUILD = '999999999999999999';

function message() {
  return {
    guildId: GUILD,
    guild: { id: GUILD, name: 'Servidor', memberCount: 3 },
    author: { id: '1', bot: false, username: 'ana' },
    content: 'un mensaje cualquiera',
    channelId: '2',
  } as never;
}

describe('listeners con el módulo desactivado', () => {
  beforeEach(() => {
    state.enabled = false;
    vi.mocked(prisma.guild.findFirst).mockClear();
    vi.mocked(isModuleEnabled).mockClear();
  });

  it('el automod no carga reglas', async () => {
    await new AutomodDetector('bot').handle(message(), {} as never);
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'automod');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });

  it('los triggers no se evalúan', async () => {
    await new TriggerEvents('bot')['onMessage'](message());
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'tags');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });

  it('no se otorga experiencia', async () => {
    await new LevelEvents('bot')['onMessage'](message());
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'levels');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });

  it('no se buscan destacados', async () => {
    await new HighlightEvents('bot')['onMessage'](message());
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'utilities');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });

  it('no se cargan las bienvenidas', async () => {
    await expect(new GreetingEvents('bot')['loadConfig'](GUILD)).resolves.toBeNull();
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'welcome');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });

  it('no se publican registros', async () => {
    await expect(new LogEvents('bot')['target'](GUILD, 'delete')).resolves.toBeNull();
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'logging');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });

  it('el starboard no carga su configuración', async () => {
    await expect(new StarboardEvents('bot')['config'](GUILD)).resolves.toBeNull();
    expect(isModuleEnabled).toHaveBeenCalledWith('bot', GUILD, 'starboard');
    expect(prisma.guild.findFirst).not.toHaveBeenCalled();
  });
});

describe('listeners con el módulo activo', () => {
  it('continúan hasta consultar el servidor', async () => {
    state.enabled = true;
    vi.mocked(prisma.guild.findFirst).mockClear();
    await new LevelEvents('bot')['onMessage'](message());
    await new GreetingEvents('bot')['loadConfig'](GUILD);
    expect(prisma.guild.findFirst).toHaveBeenCalledTimes(2);
  });
});
