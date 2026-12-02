'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const ID_PATTERN = /^\d{5,25}$/;

function parseChannels(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter((value) => ID_PATTERN.test(value));
}

export interface AutomodChannelsInput {
  honeypotChannels: string;
  mediaOnlyChannels: string;
  honeypotPunishment: string;
}

const PUNISHMENTS = new Set(['delete', 'warn', 'timeout', 'kick', 'ban', 'message']);

export async function saveAutomodChannels(
  botId: string,
  guildDiscordId: string,
  input: AutomodChannelsInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const honeypots = parseChannels(input.honeypotChannels);
  const mediaOnly = parseChannels(input.mediaOnlyChannels);

  const punishmentType = PUNISHMENTS.has(input.honeypotPunishment)
    ? input.honeypotPunishment
    : 'delete';
  const punishment = JSON.stringify([{ type: punishmentType }]);

  // Sincroniza los honeypots: elimina los que ya no están y añade los nuevos.
  await prisma.automodHoneypot.deleteMany({
    where: { botId, guildId: guild.id, channelId: { notIn: honeypots } },
  });

  for (const channelId of honeypots) {
    await prisma.automodHoneypot.upsert({
      where: { guildId_channelId: { guildId: guild.id, channelId } },
      update: { punishment },
      create: { botId, guildId: guild.id, channelId, punishment },
    });
  }

  // Los canales solo-multimedia se guardan en la regla mediaOnly.
  await prisma.automodRule.upsert({
    where: { guildId_rule: { guildId: guild.id, rule: 'mediaOnly' } },
    update: { enabled: mediaOnly.length > 0, config: { channels: mediaOnly } as never },
    create: {
      botId,
      guildId: guild.id,
      rule: 'mediaOnly',
      enabled: mediaOnly.length > 0,
      config: { channels: mediaOnly } as never,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'automod.channels',
    target: guild.discordId,
    after: { honeypots: honeypots.length, mediaOnly: mediaOnly.length },
  });

  return { ok: true };
}
