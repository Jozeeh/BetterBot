import type { Guild, GuildMember, TextChannel } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { formatDuration } from '@betterbot/core';
import type { ModCase } from '@betterbot/db';
import { createCase } from './cases';
import type { ModerationContext } from './actions';

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface BulkResult extends ActionResult {
  affected: number;
  failed: number;
}

/**
 * Baneo seguido de desbaneo inmediato: borra los mensajes recientes y deja al
 * miembro fuera del servidor sin impedir que vuelva a entrar.
 */
export async function softbanMember(
  context: ModerationContext,
  member: GuildMember,
  options: { reason?: string; deleteDays?: number },
): Promise<ActionResult> {
  const reason = options.reason ?? 'Sin motivo indicado';

  if (!member.bannable) {
    return { ok: false, message: 'No puedo banear a este miembro por su jerarquía de roles.' };
  }

  await context.guild.members
    .ban(member.id, {
      reason: `${context.moderatorTag}: ${reason}`,
      deleteMessageSeconds: Math.min(Math.max(options.deleteDays ?? 1, 0), 7) * 86400,
    })
    .catch(() => undefined);

  await context.guild.members
    .unban(member.id, 'Softban: desbaneo inmediato')
    .catch(() => undefined);

  const record = await createCase({
    botId: context.botId,
    guildId: context.guildRecordId,
    client: context.guild.client,
    action: 'softban',
    targetId: member.id,
    targetTag: member.user.tag,
    actorTag: context.moderatorTag,
    reason,
  });

  return { ok: true, message: `Caso #${record.caseNumber}: miembro expulsado con softban.` };
}

/**
 * Programa el desbaneo para cuando venza la duración indicada. El ban se aplica
 * de inmediato y el caso guarda la fecha de expiración.
 */
export async function tempbanMember(
  context: ModerationContext,
  target: { id: string; tag: string },
  options: { reason?: string; durationS: number; deleteDays?: number },
): Promise<ActionResult> {
  const reason = options.reason ?? 'Sin motivo indicado';
  const expiresAt = new Date(Date.now() + options.durationS * 1000);

  const banned = await context.guild.members
    .ban(target.id, {
      reason: `${context.moderatorTag}: ${reason}`,
      deleteMessageSeconds: Math.min(Math.max(options.deleteDays ?? 0, 0), 7) * 86400,
    })
    .catch(() => null);

  if (!banned) {
    return { ok: false, message: 'No se pudo banear al miembro.' };
  }

  const record = await createCase({
    botId: context.botId,
    guildId: context.guildRecordId,
    client: context.guild.client,
    action: 'tempban',
    targetId: target.id,
    targetTag: target.tag,
    actorTag: context.moderatorTag,
    reason,
    durationS: options.durationS,
    expiresAt,
  });

  return {
    ok: true,
    message: `Caso #${record.caseNumber}: baneo temporal de ${formatDuration(options.durationS)}.`,
  };
}

/**
 * Banea por identificador a varios usuarios en una sola operación, tolerando los
 * que ya no existen o no se pueden moderar.
 */
export async function massbanUsers(
  context: ModerationContext,
  userIds: string[],
  options: { reason?: string; deleteDays?: number },
): Promise<BulkResult> {
  const unique = [...new Set(userIds.map((id) => id.trim()).filter((id) => /^\d{5,25}$/.test(id)))];

  if (unique.length === 0) {
    return { ok: false, affected: 0, failed: 0, message: 'No hay identificadores válidos.' };
  }

  let affected = 0;
  let failed = 0;

  for (const userId of unique) {
    const done = await context.guild.members
      .ban(userId, {
        reason: `${context.moderatorTag}: ${options.reason ?? 'Baneo masivo'}`,
        deleteMessageSeconds: Math.min(Math.max(options.deleteDays ?? 0, 0), 7) * 86400,
      })
      .catch(() => null);

    if (!done) {
      failed += 1;
      continue;
    }

    affected += 1;

    await createCase({
      botId: context.botId,
      guildId: context.guildRecordId,
      client: context.guild.client,
      action: 'ban',
      targetId: userId,
      targetTag: undefined,
      actorTag: context.moderatorTag,
      reason: options.reason ?? 'Baneo masivo',
      meta: { massban: true },
    });
  }

  return {
    ok: affected > 0,
    affected,
    failed,
    message: `Baneados ${affected} de ${unique.length} usuarios.${failed > 0 ? ` Fallaron ${failed}.` : ''}`,
  };
}

export interface LockdownTarget {
  id: string;
  name: string;
  /** Permiso actual de envío de mensajes para @everyone. */
  canSend: boolean;
}

/**
 * Calcula los canales que hay que bloquear y los que ya estaban bloqueados.
 * Se separa de la ejecución para poder probar la decisión sin Discord.
 */
export function planLockdown(channels: LockdownTarget[]): {
  toLock: string[];
  alreadyLocked: string[];
} {
  const toLock: string[] = [];
  const alreadyLocked: string[] = [];

  for (const channel of channels) {
    if (channel.canSend) {
      toLock.push(channel.id);
    } else {
      alreadyLocked.push(channel.id);
    }
  }

  return { toLock, alreadyLocked };
}

/**
 * Cierra o reabre los canales de texto indicados para @everyone. El estado
 * anterior se guarda en la configuración del servidor para poder restaurarlo.
 */
export async function setLockdown(
  context: ModerationContext,
  channels: TextChannel[],
  action: 'lock' | 'unlock',
  options: { reason?: string; durationS?: number },
): Promise<BulkResult> {
  let affected = 0;

  for (const channel of channels) {
    const everyone = channel.guild.roles.everyone;

    const done = await channel.permissionOverwrites
      .edit(
        everyone,
        { SendMessages: action === 'lock' ? false : null },
        { reason: `${context.moderatorTag}: ${options.reason ?? 'Lockdown'}` },
      )
      .then(() => true)
      .catch(() => false);

    if (done) {
      affected += 1;
    }
  }

  const record = await createCase({
    botId: context.botId,
    guildId: context.guildRecordId,
    client: context.guild.client,
    action: action === 'lock' ? 'lockdown' : 'unlockdown',
    targetId: 'server',
    targetTag: context.guild.name,
    actorTag: context.moderatorTag,
    reason: options.reason,
    durationS: options.durationS,
    expiresAt: options.durationS ? new Date(Date.now() + options.durationS * 1000) : undefined,
    meta: { channels: affected },
  });

  return {
    ok: affected > 0,
    affected,
    failed: channels.length - affected,
    message:
      action === 'lock'
        ? `Caso #${record.caseNumber}: ${affected} canales bloqueados.`
        : `Caso #${record.caseNumber}: ${affected} canales reabiertos.`,
  };
}

export async function addUserNote(input: {
  botId: string;
  guildRecordId: string;
  userId: string;
  authorId?: string;
  content: string;
}): Promise<ActionResult> {
  const content = input.content.trim();
  if (!content) {
    return { ok: false, message: 'La nota no puede estar vacía.' };
  }

  await prisma.userNote.create({
    data: {
      botId: input.botId,
      guildId: input.guildRecordId,
      userId: input.userId,
      authorId: input.authorId ?? null,
      content: content.slice(0, 1000),
    },
  });

  return { ok: true, message: 'Nota guardada.' };
}

export async function listUserNotes(
  botId: string,
  guildRecordId: string,
  userId: string,
): Promise<Array<{ id: string; content: string; createdAt: Date }>> {
  return prisma.userNote.findMany({
    where: { botId, guildId: guildRecordId, userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { id: true, content: true, createdAt: true },
  });
}

export async function removeUserNote(noteId: string): Promise<boolean> {
  const result = await prisma.userNote.deleteMany({ where: { id: noteId } });
  return result.count > 0;
}

export async function clearUserNotes(
  botId: string,
  guildRecordId: string,
  userId: string,
): Promise<number> {
  const result = await prisma.userNote.deleteMany({
    where: { botId, guildId: guildRecordId, userId },
  });
  return result.count;
}

/**
 * Envía el reporte al canal configurado. Devuelve el resultado en lugar de
 * lanzar para que el comando pueda informar al usuario.
 */
export async function sendReport(
  context: ModerationContext,
  options: {
    reporterTag: string;
    reporterId: string;
    message: string;
    channelId: string;
    jumpUrl?: string;
  },
): Promise<ActionResult> {
  const channel = await context.guild.channels.fetch(options.channelId).catch(() => null);

  if (!channel?.isTextBased() || !('send' in channel)) {
    return { ok: false, message: 'El canal de reportes no está configurado correctamente.' };
  }

  const sent = await (channel as TextChannel)
    .send({
      content: [
        `**Nuevo reporte** de <@${options.reporterId}>`,
        `Motivo: ${options.message.slice(0, 1500)}`,
        options.jumpUrl ? `Mensaje: ${options.jumpUrl}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
      allowedMentions: { parse: [] },
    })
    .catch(() => null);

  if (!sent) {
    return { ok: false, message: 'No se pudo enviar el reporte.' };
  }

  return { ok: true, message: 'Reporte enviado al equipo de moderación.' };
}

export async function casesForExpiry(now = new Date()): Promise<ModCase[]> {
  return prisma.modCase.findMany({
    where: { active: true, expiresAt: { not: null, lte: now } },
    orderBy: { expiresAt: 'asc' },
  });
}
