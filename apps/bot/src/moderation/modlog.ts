import { EmbedBuilder, type Client } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { formatDuration } from '@betterbot/core';
import { logger } from '../logger';

const ACTION_LABELS: Record<string, string> = {
  ban: 'Baneo',
  tempban: 'Baneo temporal',
  kick: 'Expulsión',
  timeout: 'Aislamiento',
  mute: 'Silencio',
  untimeout: 'Aislamiento retirado',
  warn: 'Advertencia',
  softban: 'Baneo suave',
};

const ACTION_COLORS: Record<string, number> = {
  ban: 0xed4245,
  tempban: 0xed4245,
  kick: 0xe67e22,
  timeout: 0xfaa61a,
  mute: 0xfaa61a,
  untimeout: 0x3ba55d,
  warn: 0x5865f2,
  softban: 0xed4245,
};

export interface CaseRecord {
  id: string;
  caseNumber: number;
  action: string;
  targetId: string;
  targetTag: string | null;
  actorTag: string | null;
  reason: string | null;
  duration: number | null;
  createdAt: Date;
}

export function buildCaseEmbed(record: CaseRecord): EmbedBuilder {
  const label = ACTION_LABELS[record.action] ?? record.action;
  const embed = new EmbedBuilder()
    .setTitle(`Caso #${record.caseNumber} · ${label}`)
    .setColor(ACTION_COLORS[record.action] ?? 0x5865f2)
    .addFields(
      { name: 'Miembro', value: record.targetTag ?? record.targetId, inline: true },
      { name: 'Moderador', value: record.actorTag ?? 'Automod', inline: true },
      { name: 'Motivo', value: record.reason ?? 'Sin motivo' },
    )
    .setTimestamp(record.createdAt);

  if (record.duration) {
    embed.addFields({ name: 'Duración', value: formatDuration(record.duration), inline: true });
  }

  return embed;
}

/**
 * Publica un caso en el canal de modlogs configurado. Si no hay modlog definido,
 * usa el canal de moderación por defecto del registro de eventos.
 */
export async function publishCase(
  client: Client,
  botId: string,
  guildRecordId: string,
  record: CaseRecord,
): Promise<boolean> {
  const modlog = await prisma.modLog.findFirst({
    where: { botId, guildId: guildRecordId },
    orderBy: { createdAt: 'asc' },
  });

  let channelId = modlog?.channelId ?? null;

  if (!channelId) {
    const logConfig = await prisma.logConfig.findUnique({
      where: { guildId: guildRecordId },
      select: { memberChannelId: true, channelId: true },
    });
    channelId = logConfig?.memberChannelId ?? logConfig?.channelId ?? null;
  }

  if (!channelId) {
    return false;
  }

  const guild = await prisma.guild.findUnique({
    where: { id: guildRecordId },
    select: { discordId: true },
  });

  if (!guild) {
    return false;
  }

  const discordGuild = await client.guilds.fetch(guild.discordId).catch(() => null);
  if (!discordGuild) {
    return false;
  }

  const channel = await discordGuild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !('send' in channel)) {
    return false;
  }

  const sent = await channel.send({ embeds: [buildCaseEmbed(record)] }).catch(() => null);

  if (!sent) {
    logger.warn('No se pudo publicar el caso en modlogs', { botId, caseNumber: record.caseNumber });
    return false;
  }

  return true;
}
