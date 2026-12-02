'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const ID_PATTERN = /^\d{5,25}$/;

export async function addVoiceLink(
  botId: string,
  guildDiscordId: string,
  input: { channelId: string; roleId: string },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(input.channelId.trim()) || !ID_PATTERN.test(input.roleId.trim())) {
    return { ok: false, error: 'El canal y el rol deben ser identificadores válidos' };
  }

  await prisma.voiceLink.upsert({
    where: { guildId_channelId: { guildId: guild.id, channelId: input.channelId.trim() } },
    update: { roleId: input.roleId.trim() },
    create: {
      botId,
      guildId: guild.id,
      channelId: input.channelId.trim(),
      roleId: input.roleId.trim(),
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'voicelink.save',
    target: input.channelId,
    after: { roleId: input.roleId },
  });

  return { ok: true };
}

export async function removeVoiceLink(
  botId: string,
  guildDiscordId: string,
  channelId: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.voiceLink.deleteMany({ where: { botId, guildId: guild.id, channelId } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'voicelink.remove',
    target: channelId,
  });

  return { ok: true };
}

export async function setBirthday(
  botId: string,
  guildDiscordId: string,
  input: { userId: string; day: number; month: number; year?: number },
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(input.userId.trim())) {
    return { ok: false, error: 'El identificador del miembro no es válido' };
  }
  if (input.month < 1 || input.month > 12) {
    return { ok: false, error: 'El mes debe estar entre 1 y 12' };
  }
  if (input.day < 1 || input.day > 31) {
    return { ok: false, error: 'El día debe estar entre 1 y 31' };
  }

  await prisma.birthday.upsert({
    where: {
      botId_guildId_userId: {
        botId,
        guildId: guild.id,
        userId: input.userId.trim(),
      },
    },
    update: { day: input.day, month: input.month, year: input.year ?? null },
    create: {
      botId,
      guildId: guild.id,
      userId: input.userId.trim(),
      day: input.day,
      month: input.month,
      year: input.year ?? null,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'birthday.save',
    target: input.userId,
    after: { day: input.day, month: input.month },
  });

  return { ok: true };
}

export async function removeBirthday(
  botId: string,
  guildDiscordId: string,
  userId: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.birthday.deleteMany({ where: { botId, guildId: guild.id, userId } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'birthday.remove',
    target: userId,
  });

  return { ok: true };
}
