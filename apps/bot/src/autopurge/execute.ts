import type { Client, TextChannel } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { logger } from '../logger';
import { planPurge, type PurgeCandidate } from './purge';

const MAX_FETCH_PER_RUN = 500;

export interface PurgePayload {
  autopurgeId: string;
  guildId: string;
  channelId: string;
  messageType: string;
  keepLast: number;
}

export interface PurgeResult {
  ok: boolean;
  deleted: number;
  reason?: string;
}

/**
 * Ejecuta una purga concreta sobre un canal. Lee los mensajes recientes, decide
 * cuáles borrar y aplica el borrado respetando los límites de Discord.
 */
export async function executePurge(client: Client, payload: PurgePayload): Promise<PurgeResult> {
  const guild = await client.guilds.fetch(payload.guildId).catch(() => null);
  if (!guild) {
    return { ok: false, deleted: 0, reason: 'No se pudo acceder al servidor' };
  }

  const channel = await guild.channels.fetch(payload.channelId).catch(() => null);
  if (!channel) {
    return { ok: false, deleted: 0, reason: 'No se pudo acceder al canal' };
  }

  if (!channel.isTextBased() || !('bulkDelete' in channel)) {
    return { ok: false, deleted: 0, reason: 'El canal no admite purgas' };
  }

  const textChannel = channel as TextChannel;
  const me = guild.members.me;

  if (!me) {
    return { ok: false, deleted: 0, reason: 'El bot no está en el servidor' };
  }

  const permissions = textChannel.permissionsFor(me);
  if (!permissions?.has('ManageMessages')) {
    return { ok: false, deleted: 0, reason: 'Faltan permisos para gestionar mensajes' };
  }

  if (!permissions.has('ReadMessageHistory')) {
    return { ok: false, deleted: 0, reason: 'Faltan permisos para leer el historial' };
  }

  const candidates: PurgeCandidate[] = [];
  let lastId: string | undefined;
  let fetched = 0;

  while (fetched < MAX_FETCH_PER_RUN) {
    const batch = await textChannel.messages
      .fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) })
      .catch(() => null);

    if (!batch || batch.size === 0) {
      break;
    }

    for (const message of batch.values()) {
      candidates.push({
        id: message.id,
        createdAt: message.createdTimestamp,
        content: message.content ?? '',
        authorBot: message.author.bot,
        attachmentCount: message.attachments.size,
        pinned: message.pinned,
      });
    }

    fetched += batch.size;
    lastId = batch.last()?.id;

    if (batch.size < 100) {
      break;
    }
  }

  if (candidates.length === 0) {
    return { ok: true, deleted: 0 };
  }

  const plan = planPurge(candidates, payload.messageType, payload.keepLast);
  let deleted = 0;

  if (plan.bulk.length > 0) {
    const removed = await textChannel.bulkDelete(plan.bulk, true).catch(() => null);
    deleted += removed?.size ?? 0;
  }

  for (const id of plan.individual) {
    const message = await textChannel.messages.fetch(id).catch(() => null);
    const removed = await message?.delete().catch(() => null);
    if (removed) {
      deleted += 1;
    }
  }

  logger.info('Purga ejecutada', {
    guildId: payload.guildId,
    channelId: payload.channelId,
    messageType: payload.messageType,
    deleted,
    kept: plan.kept,
  });

  return { ok: true, deleted };
}

/** Marca la configuración como ejecutada para que el planificador espere. */
export async function markPurgeRun(autopurgeId: string): Promise<void> {
  await prisma.autopurgeChannel
    .update({ where: { id: autopurgeId }, data: { lastRunAt: new Date() } })
    .catch(() => undefined);
}
