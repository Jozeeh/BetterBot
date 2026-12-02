'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { LOG_EVENTS } from '@/app/dashboard/[botId]/g/[guildId]/logging/events-meta';

export interface LogConfigInput {
  channelId: string;
  messageChannelId: string;
  memberChannelId: string;
  joinChannelId: string;
  serverChannelId: string;
  voiceChannelId: string;
  events: string[];
}

const ID_PATTERN = /^\d{5,25}$/;

function normalizeChannel(value: string): string | null {
  const trimmed = value.trim();
  return ID_PATTERN.test(trimmed) ? trimmed : null;
}

export async function saveLogConfig(
  botId: string,
  guildDiscordId: string,
  input: LogConfigInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  let mask = 0;
  for (const key of input.events) {
    const bit = LOG_EVENTS[key];
    if (bit) {
      mask |= bit;
    }
  }

  const data = {
    channelId: normalizeChannel(input.channelId),
    messageChannelId: normalizeChannel(input.messageChannelId),
    memberChannelId: normalizeChannel(input.memberChannelId),
    joinChannelId: normalizeChannel(input.joinChannelId),
    serverChannelId: normalizeChannel(input.serverChannelId),
    voiceChannelId: normalizeChannel(input.voiceChannelId),
    eventMask: mask,
  };

  await prisma.logConfig.upsert({
    where: { guildId: guild.id },
    update: data,
    create: { botId, guildId: guild.id, ...data },
  });

  // El estado activo del módulo solo se cambia desde la página de módulos.
  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module: 'logging' } },
    update: { config: { channelId: data.channelId } as never },
    create: {
      botId,
      guildId: guild.id,
      module: 'logging',
      config: { channelId: data.channelId } as never,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'logging.update',
    target: guild.discordId,
    after: { mask, events: input.events.length },
  });

  return { ok: true };
}
