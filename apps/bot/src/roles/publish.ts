import { EmbedBuilder, type Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import { logger } from '../logger';

const BATCH_SIZE = 10;

/** Texto del mensaje de reaction roles: descripción y lista de pares. */
export function reactionRoleDescription(
  description: string | null,
  pairs: Array<{ emoji: string; roleId: string; label: string | null }>,
): string {
  const lines = pairs.map((pair) => {
    const emoji = pair.emoji.includes(':') ? `<:${pair.emoji}>` : pair.emoji;
    return `${emoji} <@&${pair.roleId}>${pair.label ? ` — ${pair.label}` : ''}`;
  });
  return [description?.trim(), lines.join('\n')].filter(Boolean).join('\n\n').slice(0, 4096);
}

/**
 * Publica en Discord los mensajes de reaction roles creados desde el panel que
 * todavía no tienen mensaje asociado, añade las reacciones y guarda el
 * identificador para que los eventos de reacción los reconozcan.
 */
export async function publishReactionRoleMessages(client: Client, botId: string): Promise<number> {
  const guildIds = await enabledGuildIds(botId, 'reactionroles');
  if (guildIds.length === 0) {
    return 0;
  }

  const pending = await prisma.reactionRoleMessage.findMany({
    where: { botId, guildId: { in: guildIds }, messageId: null },
    include: { pairs: { orderBy: { position: 'asc' } } },
    orderBy: { createdAt: 'asc' },
    take: BATCH_SIZE,
  });

  let published = 0;

  for (const entry of pending) {
    const guild = await prisma.guild.findFirst({
      where: { id: entry.guildId, botId },
      select: { discordId: true },
    });
    const discordGuild = guild ? client.guilds.cache.get(guild.discordId) : undefined;
    if (!discordGuild || entry.pairs.length === 0) {
      continue;
    }

    const channel = await discordGuild.channels.fetch(entry.channelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) {
      continue;
    }

    const message = await channel
      .send({
        embeds: [
          new EmbedBuilder()
            .setTitle(entry.title?.slice(0, 256) || 'Roles')
            .setDescription(reactionRoleDescription(entry.description, entry.pairs))
            .setColor(0x5865f2),
        ],
        allowedMentions: { parse: [] },
      })
      .catch((error: unknown) => {
        logger.warn('No se pudo publicar un mensaje de reaction roles', {
          botId,
          id: entry.id,
          error: error instanceof Error ? error.message : String(error),
        });
        return null;
      });

    if (!message) {
      continue;
    }

    await prisma.reactionRoleMessage.update({
      where: { id: entry.id },
      data: { messageId: message.id },
    });

    for (const pair of entry.pairs) {
      await message.react(pair.emoji).catch(() => undefined);
    }

    published += 1;
  }

  return published;
}
