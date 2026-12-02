import type { APIEmbed, Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import { logger } from '../logger';

/** Prefijo del identificador provisional de los embeds guardados en el panel. */
export const DRAFT_PREFIX = 'draft-';

const BATCH_SIZE = 10;

export function isDraftMessageId(messageId: string): boolean {
  return messageId.startsWith(DRAFT_PREFIX);
}

/**
 * Publica los embeds guardados en el panel que siguen como borrador. Los embeds
 * marcados como ocultos se conservan como borrador y no se envían.
 */
export async function publishDraftEmbeds(client: Client, botId: string): Promise<number> {
  const guildIds = await enabledGuildIds(botId, 'embeds');
  if (guildIds.length === 0) {
    return 0;
  }

  const drafts = await prisma.embedMessage.findMany({
    where: {
      botId,
      guildId: { in: guildIds },
      hidden: false,
      messageId: { startsWith: DRAFT_PREFIX },
    },
    orderBy: { createdAt: 'asc' },
    take: BATCH_SIZE,
  });

  let published = 0;

  for (const draft of drafts) {
    const guild = await prisma.guild.findFirst({
      where: { id: draft.guildId, botId },
      select: { discordId: true },
    });
    const discordGuild = guild ? client.guilds.cache.get(guild.discordId) : undefined;
    if (!discordGuild) {
      continue;
    }

    const channel = await discordGuild.channels.fetch(draft.channelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) {
      continue;
    }

    const message = await channel
      .send({ embeds: [draft.json as APIEmbed], allowedMentions: { parse: [] } })
      .catch((error: unknown) => {
        logger.warn('No se pudo publicar un embed del panel', {
          botId,
          id: draft.id,
          error: error instanceof Error ? error.message : String(error),
        });
        return null;
      });

    if (!message) {
      continue;
    }

    await prisma.embedMessage.update({
      where: { id: draft.id },
      data: { messageId: message.id },
    });
    published += 1;
  }

  return published;
}
