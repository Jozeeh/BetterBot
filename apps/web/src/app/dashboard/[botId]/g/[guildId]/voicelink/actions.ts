'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';
import { intInRange } from '@/lib/forms';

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
  const month = intInRange(input.month, 1, 12);
  if (month === null) {
    return { ok: false, error: 'El mes debe estar entre 1 y 12' };
  }
  // Se usa un año bisiesto para admitir el 29 de febrero.
  const daysInMonth = new Date(Date.UTC(2024, month, 0)).getUTCDate();
  const day = intInRange(input.day, 1, daysInMonth);
  if (day === null) {
    return { ok: false, error: `El día debe estar entre 1 y ${daysInMonth} para ese mes` };
  }
  const year =
    input.year === undefined || input.year === null
      ? null
      : intInRange(input.year, 1900, new Date().getUTCFullYear());
  if (input.year !== undefined && input.year !== null && year === null) {
    return { ok: false, error: 'El año de nacimiento no es válido' };
  }

  await prisma.birthday.upsert({
    where: {
      botId_guildId_userId: {
        botId,
        guildId: guild.id,
        userId: input.userId.trim(),
      },
    },
    update: { day, month, year },
    create: {
      botId,
      guildId: guild.id,
      userId: input.userId.trim(),
      day,
      month,
      year,
    },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'birthday.save',
    target: input.userId,
    after: { day, month },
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
