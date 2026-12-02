import type { Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';

/**
 * Republica los mensajes fijados cuando se cumple su intervalo. Mantiene el
 * mensaje anterior eliminado para que solo haya uno visible en el canal.
 */
export async function republishStickies(client: Client, botId: string): Promise<number> {
  const guildIds = await enabledGuildIds(botId, 'utilities');
  if (guildIds.length === 0) {
    return 0;
  }

  const stickies = await prisma.stickyMessage.findMany({
    where: { botId, guildId: { in: guildIds } },
    take: 50,
  });

  let republished = 0;

  for (const sticky of stickies) {
    if (!shouldRepublish(sticky.lastMessageId, sticky.updatedAt, sticky.durationS)) {
      continue;
    }

    const guild = await prisma.guild.findUnique({
      where: { id: sticky.guildId },
      select: { discordId: true, botId: true },
    });

    if (!guild || guild.botId !== botId) {
      continue;
    }

    const discordGuild = await client.guilds.fetch(guild.discordId).catch(() => null);
    if (!discordGuild) {
      continue;
    }

    const channel = await discordGuild.channels.fetch(sticky.channelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) {
      continue;
    }

    if (sticky.lastMessageId) {
      const previous = await channel.messages.fetch(sticky.lastMessageId).catch(() => null);
      await previous?.delete().catch(() => undefined);
    }

    const message = await channel.send({ content: sticky.content }).catch(() => null);
    if (!message) {
      continue;
    }

    await prisma.stickyMessage.update({
      where: { id: sticky.id },
      data: { lastMessageId: message.id },
    });

    republished += 1;
  }

  return republished;
}

/**
 * Indica si un mensaje fijado debe republicarse según su intervalo. Se exporta
 * para poder probar la decisión sin depender de Discord.
 */
export function shouldRepublish(
  lastMessageId: string | null,
  updatedAt: Date,
  durationS: number,
  now = Date.now(),
): boolean {
  if (!lastMessageId) {
    return true;
  }
  return now - updatedAt.getTime() >= durationS * 1000;
}
