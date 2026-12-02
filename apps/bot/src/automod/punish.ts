import type { GuildMember, Message, TextChannel } from 'discord.js';
import { formatDuration } from '@betterbot/core';
import type { Punishment, Violation } from '@betterbot/discord';
import { createCase } from '../moderation/cases';

export interface PunishmentContext {
  botId: string;
  guildRecordId: string;
  message: Message;
  member: GuildMember | null;
  violation: Violation;
  punishments: Punishment[];
  logChannelId?: string | null;
}

export interface PunishmentOutcome {
  applied: string[];
  failed: string[];
}

async function sendNotice(
  message: Message,
  content: string,
  channelId?: string | null,
): Promise<void> {
  if (channelId) {
    const channel = await message.guild?.channels.fetch(channelId).catch(() => null);
    if (channel?.isTextBased() && 'send' in channel) {
      await (channel as TextChannel).send(content).catch(() => undefined);
      return;
    }
  }

  await (message.channel as TextChannel).send(content).catch(() => undefined);
}

/**
 * Aplica la lista de castigos configurados a una infracción detectada por
 * automod. Cada castigo se ejecuta de forma independiente: si uno falla por
 * jerarquía de roles, los demás continúan.
 */
export async function applyPunishments(context: PunishmentContext): Promise<PunishmentOutcome> {
  const applied: string[] = [];
  const failed: string[] = [];
  const { message, member, violation, punishments } = context;

  const reason = `Automod (${violation.rule}): ${violation.reason}`;

  for (const punishment of punishments) {
    try {
      switch (punishment.type) {
        case 'delete': {
          await message.delete().catch(() => undefined);
          applied.push('Mensaje eliminado');
          break;
        }

        case 'warn': {
          if (member) {
            await createCase({
              botId: context.botId,
              client: context.message.client,
              guildId: context.guildRecordId,
              action: 'warn',
              targetId: member.id,
              targetTag: member.user.tag,
              reason,
              meta: { automod: true, rule: violation.rule },
            });
            applied.push('Advertencia registrada');
          } else {
            failed.push('No se encontró al miembro para advertir');
          }
          break;
        }

        case 'mute':
        case 'timeout': {
          if (!member?.moderatable) {
            failed.push('No se pudo aislar al miembro');
            break;
          }
          const seconds = punishment.durationS ?? 600;
          await member.timeout(seconds * 1000, reason);
          await createCase({
            botId: context.botId,
            client: context.message.client,
            guildId: context.guildRecordId,
            action: 'timeout',
            targetId: member.id,
            targetTag: member.user.tag,
            reason,
            durationS: seconds,
            expiresAt: new Date(Date.now() + seconds * 1000),
            meta: { automod: true, rule: violation.rule },
          });
          applied.push(`Aislado durante ${formatDuration(seconds)}`);
          break;
        }

        case 'kick': {
          if (!member?.kickable) {
            failed.push('No se pudo expulsar al miembro');
            break;
          }
          await member.kick(reason);
          await createCase({
            botId: context.botId,
            client: context.message.client,
            guildId: context.guildRecordId,
            action: 'kick',
            targetId: member.id,
            targetTag: member.user.tag,
            reason,
            meta: { automod: true, rule: violation.rule },
          });
          applied.push('Miembro expulsado');
          break;
        }

        case 'ban': {
          if (!member?.bannable) {
            failed.push('No se pudo banear al miembro');
            break;
          }
          await context.message.guild?.members.ban(member.id, { reason });
          await createCase({
            botId: context.botId,
            client: context.message.client,
            guildId: context.guildRecordId,
            action: 'ban',
            targetId: member.id,
            targetTag: member.user.tag,
            reason,
            meta: { automod: true, rule: violation.rule },
          });
          applied.push('Miembro baneado');
          break;
        }

        case 'message': {
          await sendNotice(
            message,
            `<@${message.author.id}>, ${punishment.text ?? 'tu mensaje infringe las reglas del servidor.'}`,
          );
          applied.push('Aviso enviado en el canal');
          break;
        }

        case 'dm': {
          await message.author
            .send({
              content:
                punishment.text ??
                `Tu mensaje en **${message.guild?.name ?? 'el servidor'}** infringe las normas.`,
            })
            .catch(() => undefined);
          applied.push('Mensaje privado enviado');
          break;
        }

        case 'defer': {
          await sendNotice(
            message,
            `Infracción detectada en <#${message.channelId}>: ${violation.reason}`,
            context.logChannelId,
          );
          applied.push('Enviado al canal de moderación');
          break;
        }

        default:
          failed.push(`Castigo desconocido: ${String(punishment.type)}`);
      }
    } catch (error) {
      failed.push(error instanceof Error ? error.message : 'Error desconocido');
    }
  }

  return { applied, failed };
}
