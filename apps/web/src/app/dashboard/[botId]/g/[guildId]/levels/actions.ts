'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

export interface LevelConfigInput {
  enabled: boolean;
  xpMin: number;
  xpMax: number;
  channelId: string;
  rewards: Array<{ level: number; roleId: string }>;
}

const ID_PATTERN = /^\d{5,25}$/;

export async function saveLevelConfig(
  botId: string,
  guildDiscordId: string,
  input: LevelConfigInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const xpMin = Math.max(1, Math.min(input.xpMin, 1000));
  const xpMax = Math.max(xpMin, Math.min(input.xpMax, 1000));
  const channelId = ID_PATTERN.test(input.channelId.trim()) ? input.channelId.trim() : null;

  const config = { enabled: input.enabled, xpMin, xpMax, channelId };

  await prisma.moduleSetting.upsert({
    where: { guildId_module: { guildId: guild.id, module: 'levels' } },
    update: { enabled: input.enabled, config: config as never },
    create: {
      botId,
      guildId: guild.id,
      module: 'levels',
      enabled: input.enabled,
      config: config as never,
    },
  });

  await prisma.levelReward.deleteMany({ where: { botId, guildId: guild.id } });

  for (const reward of input.rewards) {
    if (!ID_PATTERN.test(reward.roleId) || reward.level < 1) {
      continue;
    }
    await prisma.levelReward.create({
      data: {
        botId,
        guildId: guild.id,
        level: reward.level,
        roleId: reward.roleId,
      },
    });
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'levels.update',
    target: guild.discordId,
    after: { enabled: input.enabled, rewards: input.rewards.length },
  });

  return { ok: true };
}
