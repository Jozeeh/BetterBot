'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { clampInt, snowflakeOrNull } from '@/lib/forms';

export interface AutopurgeInput {
  channelId: string;
  messageType: string;
  intervalS: number;
  keepLast: number;
  enabled: boolean;
}

const ALLOWED_TYPES = new Set(['all', 'humans', 'bots', 'links', 'invites', 'attachments']);

export async function saveAutopurge(
  botId: string,
  guildDiscordId: string,
  input: AutopurgeInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const channelId = snowflakeOrNull(input.channelId);
  if (!channelId) {
    return { ok: false, error: 'El identificador de canal no es válido' };
  }

  const messageType = ALLOWED_TYPES.has(input.messageType) ? input.messageType : 'all';
  const intervalS = clampInt(input.intervalS, 60, 604800, 3600);
  const keepLast = clampInt(input.keepLast, 0, 1000, 0);

  await prisma.autopurgeChannel.upsert({
    where: {
      guildId_channelId_messageType: {
        guildId: guild.id,
        channelId,
        messageType,
      },
    },
    update: { intervalS, keepLast, enabled: input.enabled },
    create: {
      botId,
      guildId: guild.id,
      channelId,
      messageType,
      intervalS,
      keepLast,
      enabled: input.enabled,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'autopurge.save',
    target: channelId,
    after: { ...input, channelId, messageType, intervalS, keepLast },
  });

  return { ok: true };
}

export async function removeAutopurge(
  botId: string,
  guildDiscordId: string,
  channelId: string,
  messageType: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.autopurgeChannel.deleteMany({
    where: { botId, guildId: guild.id, channelId, messageType },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'autopurge.remove',
    target: channelId,
    after: { messageType },
  });

  return { ok: true };
}
