'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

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

  if (!/^\d{5,25}$/.test(input.channelId)) {
    return { ok: false, error: 'El identificador de canal no es válido' };
  }

  const messageType = ALLOWED_TYPES.has(input.messageType) ? input.messageType : 'all';
  const intervalS = Math.max(60, Math.min(input.intervalS, 604800));
  const keepLast = Math.max(0, Math.min(input.keepLast, 1000));

  await prisma.autopurgeChannel.upsert({
    where: {
      guildId_channelId_messageType: {
        guildId: guild.id,
        channelId: input.channelId,
        messageType,
      },
    },
    update: { intervalS, keepLast, enabled: input.enabled },
    create: {
      botId,
      guildId: guild.id,
      channelId: input.channelId,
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
    target: input.channelId,
    after: { ...input, messageType, intervalS, keepLast },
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
