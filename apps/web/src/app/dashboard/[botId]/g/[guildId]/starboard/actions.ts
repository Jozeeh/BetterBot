'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { clampInt } from '@/lib/forms';

const ID_PATTERN = /^\d{5,25}$/;

export interface StarboardInput {
  channelId: string;
  emoji: string;
  threshold: number;
  nsfw: boolean;
  allowSelf: boolean;
  autostar: boolean;
  locked: boolean;
}

export async function saveStarboard(
  botId: string,
  guildDiscordId: string,
  input: StarboardInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const channelId = ID_PATTERN.test(input.channelId.trim()) ? input.channelId.trim() : null;
  if (!channelId) {
    return { ok: false, error: 'El canal del starboard es obligatorio' };
  }

  const data = {
    channelId,
    emoji: input.emoji.trim().slice(0, 64) || '⭐',
    threshold: clampInt(input.threshold, 1, 100, 3),
    nsfw: input.nsfw,
    allowSelf: input.allowSelf,
    autostar: input.autostar,
    locked: input.locked,
  };

  await prisma.starboardConfig.upsert({
    where: { guildId: guild.id },
    update: data,
    create: { botId, guildId: guild.id, ...data },
  });

  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module: 'starboard' } },
    update: { enabled: true, config: { channelId } as never },
    create: {
      botId,
      guildId: guild.id,
      module: 'starboard',
      enabled: true,
      config: { channelId } as never,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'starboard.update',
    target: guild.discordId,
    after: data,
  });

  return { ok: true };
}
