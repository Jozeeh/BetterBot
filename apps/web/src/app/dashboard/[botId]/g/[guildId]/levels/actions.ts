'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { invalidateModuleCache } from '@betterbot/db/modules';
import { clampInt, intInRange, snowflakeOrNull } from '@/lib/forms';

export interface LevelConfigInput {
  enabled: boolean;
  xpMin: number;
  xpMax: number;
  channelId: string;
  rewards: Array<{ level: number; roleId: string }>;
}

export async function saveLevelConfig(
  botId: string,
  guildDiscordId: string,
  input: LevelConfigInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  const xpMin = clampInt(input.xpMin, 1, 1000, 15);
  const xpMax = clampInt(input.xpMax, xpMin, 1000, Math.max(xpMin, 25));
  const channelId = snowflakeOrNull(input.channelId);

  const rewards = new Map<number, string>();
  for (const reward of input.rewards) {
    const level = intInRange(reward.level, 1, 1000);
    const roleId = snowflakeOrNull(reward.roleId);
    if (level === null || !roleId) {
      return {
        ok: false,
        error: 'Cada recompensa necesita un nivel entre 1 y 1000 y un rol válido',
      };
    }
    if (rewards.has(level)) {
      return { ok: false, error: `El nivel ${level} tiene más de una recompensa` };
    }
    rewards.set(level, roleId);
  }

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

  invalidateModuleCache(botId, guild.discordId);

  await prisma.levelReward.deleteMany({ where: { botId, guildId: guild.id } });

  for (const [level, roleId] of rewards) {
    await prisma.levelReward.create({
      data: { botId, guildId: guild.id, level, roleId },
    });
  }

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'levels.update',
    target: guild.discordId,
    after: { enabled: input.enabled, rewards: rewards.size },
  });

  return { ok: true };
}
