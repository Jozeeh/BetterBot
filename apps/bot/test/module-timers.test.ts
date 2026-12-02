import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ guildIds: [] as string[] }));

vi.mock('@betterbot/db/modules', async (importOriginal) => {
  const original = await importOriginal<typeof import('@betterbot/db/modules')>();
  return {
    ...original,
    enabledGuildIds: vi.fn(async () => state.guildIds),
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
      stickyMessage: model(),
      reactionRoleMessage: model(),
      embedMessage: model(),
      autofeed: model(),
      socialSubscription: model(),
    },
  };
});

const { prisma } = await import('@betterbot/db/client');
const { enabledGuildIds } = await import('@betterbot/db/modules');
const { republishStickies } = await import('../src/utilities/sticky');
const { publishReactionRoleMessages } = await import('../src/roles/publish');
const { publishDraftEmbeds } = await import('../src/content/embed-publish');
const { AutofeedPoller } = await import('../src/feeds/autofeed');
const { FeedService } = await import('../src/feeds/service');

const client = {} as never;

describe('procesos periódicos y módulos desactivados', () => {
  beforeEach(() => {
    state.guildIds = [];
    vi.clearAllMocks();
  });

  it('no republica mensajes fijados sin el módulo de utilidades', async () => {
    await expect(republishStickies(client, 'bot')).resolves.toBe(0);
    expect(enabledGuildIds).toHaveBeenCalledWith('bot', 'utilities');
    expect(prisma.stickyMessage.findMany).not.toHaveBeenCalled();
  });

  it('no publica reaction roles ni embeds sin sus módulos', async () => {
    await expect(publishReactionRoleMessages(client, 'bot')).resolves.toBe(0);
    await expect(publishDraftEmbeds(client, 'bot')).resolves.toBe(0);
    expect(enabledGuildIds).toHaveBeenCalledWith('bot', 'reactionroles');
    expect(enabledGuildIds).toHaveBeenCalledWith('bot', 'embeds');
    expect(prisma.reactionRoleMessage.findMany).not.toHaveBeenCalled();
    expect(prisma.embedMessage.findMany).not.toHaveBeenCalled();
  });

  it('no sondea fuentes sin el módulo de feeds', async () => {
    const poller = new AutofeedPoller('bot', new FeedService('bot'));
    await poller.run(client);
    expect(enabledGuildIds).toHaveBeenCalledWith('bot', 'feeds');
    expect(prisma.autofeed.findMany).not.toHaveBeenCalled();
  });

  it('limita el trabajo a los servidores con el módulo activo', async () => {
    state.guildIds = ['g1'];
    await republishStickies(client, 'bot');
    await publishReactionRoleMessages(client, 'bot');
    expect(prisma.stickyMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { botId: 'bot', guildId: { in: ['g1'] } } }),
    );
    expect(prisma.reactionRoleMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { botId: 'bot', guildId: { in: ['g1'] }, messageId: null },
      }),
    );
  });
});
