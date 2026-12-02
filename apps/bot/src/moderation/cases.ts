import { prisma } from '@betterbot/db/client';
import type { ModCase } from '@betterbot/db';
import type { Client } from 'discord.js';
import { publishCase } from './modlog';

/**
 * Obtiene el siguiente número de caso para un servidor. El número es por bot y
 * servidor, así que cada bot lleva su propia numeración de sanciones.
 */
export async function nextCaseNumber(botId: string, guildId: string): Promise<number> {
  const last = await prisma.modCase.findFirst({
    where: { botId, guildId },
    orderBy: { caseNumber: 'desc' },
    select: { caseNumber: true },
  });
  return (last?.caseNumber ?? 0) + 1;
}

export interface CreateCaseInput {
  botId: string;
  guildId: string;
  action: string;
  targetId: string;
  targetTag?: string;
  actorId?: string;
  actorTag?: string;
  reason?: string;
  durationS?: number;
  expiresAt?: Date;
  meta?: Record<string, unknown>;
  /** Cliente de Discord usado para publicar el caso en modlogs. */
  client?: Client;
}

export async function createCase(input: CreateCaseInput): Promise<ModCase> {
  const caseNumber = await nextCaseNumber(input.botId, input.guildId);

  const record = await prisma.modCase.create({
    data: {
      botId: input.botId,
      guildId: input.guildId,
      caseNumber,
      action: input.action,
      targetId: input.targetId,
      targetTag: input.targetTag ?? null,
      actorId: input.actorId ?? null,
      actorTag: input.actorTag ?? null,
      reason: input.reason ?? null,
      duration: input.durationS ?? null,
      expiresAt: input.expiresAt ?? null,
      meta: (input.meta ?? null) as never,
    },
  });

  if (input.client) {
    await publishCase(input.client, input.botId, input.guildId, record).catch(() => false);
  }

  return record;
}

export async function addWarning(input: {
  botId: string;
  guildId: string;
  userId: string;
  reason?: string;
}) {
  return prisma.warning.create({
    data: {
      botId: input.botId,
      guildId: input.guildId,
      userId: input.userId,
      reason: input.reason ?? null,
    },
  });
}

export async function countWarnings(
  botId: string,
  guildId: string,
  userId: string,
): Promise<number> {
  return prisma.warning.count({ where: { botId, guildId, userId } });
}

export async function listWarnings(botId: string, guildId: string, userId: string, limit = 10) {
  return prisma.warning.findMany({
    where: { botId, guildId, userId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

export async function clearWarnings(
  botId: string,
  guildId: string,
  userId: string,
): Promise<number> {
  const result = await prisma.warning.deleteMany({ where: { botId, guildId, userId } });
  return result.count;
}

/**
 * Marca como inactivas las sanciones temporales que ya vencieron. Se invoca
 * periódicamente para que la interfaz no muestre castigos caducados.
 */
export async function expireCases(now = new Date()): Promise<number> {
  const result = await prisma.modCase.updateMany({
    where: { active: true, expiresAt: { not: null, lte: now } },
    data: { active: false },
  });
  return result.count;
}
