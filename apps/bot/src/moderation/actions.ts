import { EmbedBuilder, type GuildMember, type Guild, type User } from 'discord.js';
import { addWarning, countWarnings, createCase } from './cases';
import { formatDuration, MAX_TIMEOUT_SECONDS } from '@betterbot/core';

export interface ModerationContext {
  botId: string;
  guild: Guild;
  guildRecordId: string;
  moderator: User;
  moderatorTag: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

function embed(title: string, description: string, color: number): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(title)
    .setDescription(description)
    .setColor(color)
    .setTimestamp();
}

async function sendDm(member: GuildMember, title: string, message: string): Promise<void> {
  try {
    await member.send({ embeds: [embed(title, message, 0xed4245)] });
  } catch {
    // El miembro puede tener los mensajes privados cerrados.
  }
}

export async function banMember(
  context: ModerationContext,
  member: GuildMember,
  options: { reason?: string; deleteDays?: number; durationS?: number },
): Promise<ActionResult> {
  const reason = options.reason ?? 'Sin motivo indicado';

  if (!member.bannable) {
    return { ok: false, message: 'No puedo banear a este miembro por su jerarquía de roles.' };
  }

  await sendDm(member, 'Has sido baneado', `Servidor: ${context.guild.name}\nMotivo: ${reason}`);

  await context.guild.members.ban(member.id, {
    reason: `${context.moderatorTag}: ${reason}`,
    deleteMessageSeconds: Math.min(Math.max(options.deleteDays ?? 0, 0), 7) * 86400,
  });

  const expiresAt = options.durationS ? new Date(Date.now() + options.durationS * 1000) : undefined;

  const record = await createCase({
    botId: context.botId,
    client: context.guild.client,
    guildId: context.guildRecordId,
    action: options.durationS ? 'tempban' : 'ban',
    targetId: member.id,
    targetTag: member.user.tag,
    actorTag: context.moderatorTag,
    reason,
    durationS: options.durationS,
    expiresAt,
  });

  return { ok: true, message: `Caso #${record.caseNumber}: miembro baneado.` };
}

export async function kickMember(
  context: ModerationContext,
  member: GuildMember,
  options: { reason?: string },
): Promise<ActionResult> {
  const reason = options.reason ?? 'Sin motivo indicado';

  if (!member.kickable) {
    return { ok: false, message: 'No puedo expulsar a este miembro por su jerarquía de roles.' };
  }

  await sendDm(member, 'Has sido expulsado', `Servidor: ${context.guild.name}\nMotivo: ${reason}`);
  await member.kick(`${context.moderatorTag}: ${reason}`);

  const record = await createCase({
    botId: context.botId,
    client: context.guild.client,
    guildId: context.guildRecordId,
    action: 'kick',
    targetId: member.id,
    targetTag: member.user.tag,
    actorTag: context.moderatorTag,
    reason,
  });

  return { ok: true, message: `Caso #${record.caseNumber}: miembro expulsado.` };
}

/**
 * Aplica un aislamiento temporal usando el mecanismo nativo de Discord.
 * El límite de la API es de 28 días.
 */
export async function timeoutMember(
  context: ModerationContext,
  member: GuildMember,
  options: { reason?: string; durationS: number },
): Promise<ActionResult> {
  const reason = options.reason ?? 'Sin motivo indicado';
  const seconds = Math.min(options.durationS, MAX_TIMEOUT_SECONDS);

  if (!member.moderatable) {
    return { ok: false, message: 'No puedo aislar a este miembro por su jerarquía de roles.' };
  }

  await member.timeout(seconds * 1000, `${context.moderatorTag}: ${reason}`);

  const record = await createCase({
    botId: context.botId,
    client: context.guild.client,
    guildId: context.guildRecordId,
    action: seconds >= MAX_TIMEOUT_SECONDS ? 'mute' : 'timeout',
    targetId: member.id,
    targetTag: member.user.tag,
    actorTag: context.moderatorTag,
    reason,
    durationS: seconds,
    expiresAt: new Date(Date.now() + seconds * 1000),
  });

  return {
    ok: true,
    message: `Caso #${record.caseNumber}: miembro aislado durante ${formatDuration(seconds)}.`,
  };
}

export async function removeTimeout(
  context: ModerationContext,
  member: GuildMember,
  options: { reason?: string },
): Promise<ActionResult> {
  if (!member.isCommunicationDisabled()) {
    return { ok: false, message: 'Ese miembro no está aislado.' };
  }

  await member.timeout(null, `${context.moderatorTag}: ${options.reason ?? 'Sin motivo'}`);

  const record = await createCase({
    botId: context.botId,
    client: context.guild.client,
    guildId: context.guildRecordId,
    action: 'untimeout',
    targetId: member.id,
    targetTag: member.user.tag,
    actorTag: context.moderatorTag,
    reason: options.reason,
  });

  return { ok: true, message: `Caso #${record.caseNumber}: aislamiento retirado.` };
}

export async function warnMember(
  context: ModerationContext,
  member: GuildMember,
  options: { reason?: string },
): Promise<ActionResult> {
  const reason = options.reason ?? 'Sin motivo indicado';

  await addWarning({
    botId: context.botId,
    guildId: context.guildRecordId,
    userId: member.id,
    reason,
  });

  const total = await countWarnings(context.botId, context.guildRecordId, member.id);

  await sendDm(
    member,
    'Has recibido una advertencia',
    `Servidor: ${context.guild.name}\nMotivo: ${reason}\nTotal de advertencias: ${total}`,
  );

  const record = await createCase({
    botId: context.botId,
    client: context.guild.client,
    guildId: context.guildRecordId,
    action: 'warn',
    targetId: member.id,
    targetTag: member.user.tag,
    actorTag: context.moderatorTag,
    reason,
    meta: { total },
  });

  return {
    ok: true,
    message: `Caso #${record.caseNumber}: advertencia registrada (${total} en total).`,
  };
}
