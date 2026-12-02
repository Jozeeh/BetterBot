'use server';

import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { recordAudit } from '@/lib/audit';

const ID_PATTERN = /^\d{5,25}$/;
const MAX_TIMED_ROLE_SECONDS = 365 * 24 * 3600;

export async function addAutorole(
  botId: string,
  guildDiscordId: string,
  roleId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(roleId)) {
    return { ok: false, error: 'El identificador del rol no es válido' };
  }

  await prisma.autorole.upsert({
    where: { guildId_roleId: { guildId: guild.id, roleId } },
    update: {},
    create: { botId, guildId: guild.id, roleId },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'autorole.add',
    target: roleId,
  });

  return { ok: true };
}

export async function removeAutorole(
  botId: string,
  guildDiscordId: string,
  roleId: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.autorole.deleteMany({ where: { botId, guildId: guild.id, roleId } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'autorole.remove',
    target: roleId,
  });

  return { ok: true };
}

export async function addTimedRole(
  botId: string,
  guildDiscordId: string,
  roleId: string,
  delaySeconds: number,
): Promise<{ ok: boolean; error?: string }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  if (!ID_PATTERN.test(roleId)) {
    return { ok: false, error: 'El identificador del rol no es válido' };
  }
  if (!Number.isFinite(delaySeconds) || delaySeconds < 60) {
    return { ok: false, error: 'El tiempo mínimo es de 60 segundos' };
  }
  if (delaySeconds > MAX_TIMED_ROLE_SECONDS) {
    return { ok: false, error: 'El tiempo máximo es de un año' };
  }

  await prisma.timedRole.upsert({
    where: { guildId_roleId: { guildId: guild.id, roleId } },
    update: { delayS: Math.floor(delaySeconds) },
    create: { botId, guildId: guild.id, roleId, delayS: Math.floor(delaySeconds) },
  });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'timedrole.add',
    target: roleId,
    after: { delayS: delaySeconds },
  });

  return { ok: true };
}

export async function removeTimedRole(
  botId: string,
  guildDiscordId: string,
  roleId: string,
): Promise<{ ok: boolean }> {
  const { user, guild } = await requireGuildAccess(botId, guildDiscordId);

  await prisma.timedRole.deleteMany({ where: { botId, guildId: guild.id, roleId } });

  await recordAudit({
    userId: user.id,
    botId,
    guildId: guild.id,
    action: 'timedrole.remove',
    target: roleId,
  });

  return { ok: true };
}
