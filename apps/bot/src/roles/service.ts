import type { GuildMember } from 'discord.js';
import { prisma } from '@betterbot/db/client';

export interface RoleFailure {
  roleId: string;
  reason: string;
}

export interface RoleResult {
  added: string[];
  removed: string[];
  failed: RoleFailure[];
}

function failureReason(error: unknown): string {
  if (error instanceof Error) {
    if (error.message.includes('Missing Permissions')) {
      return 'Faltan permisos o el rol está por encima del bot';
    }
    return error.message;
  }
  return 'Error desconocido';
}

export async function addRoles(member: GuildMember, roleIds: string[]): Promise<RoleResult> {
  const result: RoleResult = { added: [], removed: [], failed: [] };

  for (const roleId of roleIds) {
    if (member.roles.cache.has(roleId)) {
      continue;
    }
    try {
      await member.roles.add(roleId, 'BetterBot');
      result.added.push(roleId);
    } catch (error) {
      result.failed.push({ roleId, reason: failureReason(error) });
    }
  }

  return result;
}

export async function removeRoles(member: GuildMember, roleIds: string[]): Promise<RoleResult> {
  const result: RoleResult = { added: [], removed: [], failed: [] };

  for (const roleId of roleIds) {
    if (!member.roles.cache.has(roleId)) {
      continue;
    }
    try {
      await member.roles.remove(roleId, 'BetterBot');
      result.removed.push(roleId);
    } catch (error) {
      result.failed.push({ roleId, reason: failureReason(error) });
    }
  }

  return result;
}

export async function listAutoroles(botId: string, guildRecordId: string): Promise<string[]> {
  const roles = await prisma.autorole.findMany({
    where: { botId, guildId: guildRecordId },
    select: { roleId: true },
  });
  return roles.map((role) => role.roleId);
}

export async function listStickyRoles(botId: string, guildRecordId: string): Promise<string[]> {
  const config = await prisma.guildConfig.findUnique({
    where: { guildId: guildRecordId },
    select: { flags: true },
  });

  const flags = (config?.flags ?? {}) as { stickyRoles?: string[] };
  return Array.isArray(flags.stickyRoles) ? flags.stickyRoles : [];
}

/**
 * Roles que se asignan al entrar al servidor: autoroles más los roles pegados
 * que el miembro tenía antes de irse.
 */
export async function rolesForJoin(botId: string, guildRecordId: string): Promise<string[]> {
  const [autoroles, sticky] = await Promise.all([
    listAutoroles(botId, guildRecordId),
    listStickyRoles(botId, guildRecordId),
  ]);
  return [...new Set([...autoroles, ...sticky])];
}

export async function scheduleTimedRoles(
  botId: string,
  guildRecordId: string,
  guildDiscordId: string,
  userId: string,
): Promise<number> {
  const timed = await prisma.timedRole.findMany({
    where: { botId, guildId: guildRecordId },
    select: { roleId: true, delayS: true },
  });

  if (timed.length === 0) {
    return 0;
  }

  const now = Date.now();
  for (const entry of timed) {
    await prisma.job.create({
      data: {
        botId,
        kind: 'roles.timed',
        payload: {
          guildId: guildDiscordId,
          guildRecordId,
          userId,
          roleId: entry.roleId,
        },
        runAt: new Date(now + entry.delayS * 1000),
        maxAttempts: 2,
      },
    });
  }

  return timed.length;
}

export async function createTempRole(input: {
  botId: string;
  guildRecordId: string;
  userId: string;
  roleId: string;
  durationS: number;
}): Promise<void> {
  await prisma.tempRole.create({
    data: {
      botId: input.botId,
      guildId: input.guildRecordId,
      userId: input.userId,
      roleId: input.roleId,
      expiresAt: new Date(Date.now() + input.durationS * 1000),
    },
  });
}

export async function expireTempRoles(now = new Date()): Promise<number> {
  const result = await prisma.tempRole.deleteMany({ where: { expiresAt: { lte: now } } });
  return result.count;
}

/** Guarda los roles actuales de un miembro para reasignarlos si vuelve. */
export async function captureStickyRoles(
  botId: string,
  guildRecordId: string,
  roleIds: string[],
): Promise<void> {
  const config = await prisma.guildConfig.findUnique({
    where: { guildId: guildRecordId },
    select: { flags: true },
  });

  const flags = (config?.flags ?? {}) as Record<string, unknown>;
  const stickyRoles = Array.isArray(flags.stickyRoles) ? (flags.stickyRoles as string[]) : [];

  const filtered = roleIds.filter((roleId) => !stickyRoles.includes(roleId));

  await prisma.guildConfig.upsert({
    where: { guildId: guildRecordId },
    update: { flags: { ...flags, stickyRoles: filtered } as never },
    create: {
      botId,
      guildId: guildRecordId,
      flags: { stickyRoles: filtered } as never,
    },
  });
}
