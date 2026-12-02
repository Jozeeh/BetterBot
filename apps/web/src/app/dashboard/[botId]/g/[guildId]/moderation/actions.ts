'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { clampInt } from '@/lib/forms';

const ID_PATTERN = /^\d{5,25}$/;

export interface ModerationSettingsInput {
  reportChannelId: string;
  modlogChannelId: string;
  warnThreshold: number;
}

export async function saveModerationSettings(
  botId: string,
  guildDiscordId: string,
  input: ModerationSettingsInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const reportChannelId = ID_PATTERN.test(input.reportChannelId.trim())
    ? input.reportChannelId.trim()
    : null;
  const modlogChannelId = ID_PATTERN.test(input.modlogChannelId.trim())
    ? input.modlogChannelId.trim()
    : null;

  const config = {
    reportChannelId,
    warnThreshold: clampInt(input.warnThreshold, 0, 50, 0),
  };

  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module: 'moderation' } },
    update: { enabled: true, config: config as never },
    create: {
      botId,
      guildId: guild.id,
      module: 'moderation',
      enabled: true,
      config: config as never,
    },
  });

  // Modlog: se reutiliza el registro existente o se crea uno por defecto.
  const existing = await prisma.modLog.findFirst({
    where: { botId, guildId: guild.id },
    orderBy: { createdAt: 'asc' },
  });

  if (existing) {
    await prisma.modLog.update({
      where: { id: existing.id },
      data: { channelId: modlogChannelId },
    });
  } else if (modlogChannelId) {
    await prisma.modLog.create({
      data: { botId, guildId: guild.id, name: 'modlog', channelId: modlogChannelId },
    });
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'moderation.update',
    target: guild.discordId,
    after: config,
  });

  return { ok: true };
}
