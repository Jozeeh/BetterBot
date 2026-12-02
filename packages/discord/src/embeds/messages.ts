import { PermissionBits } from '../limits';
import { parseEmbedJson, type EmbedDraft } from './builder';

/** Tipos de canal de la API de Discord en los que el panel puede publicar. */
export const ChannelTypes = {
  GuildText: 0,
  GuildVoice: 2,
  GuildCategory: 4,
  GuildAnnouncement: 5,
  GuildForum: 15,
} as const;

const SENDABLE_TYPES: ReadonlySet<number> = new Set([
  ChannelTypes.GuildText,
  ChannelTypes.GuildAnnouncement,
]);

const SNOWFLAKE_PATTERN = /^\d{17,20}$/;
const MESSAGE_LINK_PATTERN =
  /^https?:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/channels\/(\d{17,20})\/(\d{17,20})\/(\d{17,20})\/?$/i;
const CHANNEL_MESSAGE_PAIR_PATTERN = /^(\d{17,20})-(\d{17,20})$/;

const ADMINISTRATOR = 1n << 3n;
const REQUIRED_TO_SEND =
  PermissionBits.ViewChannel | PermissionBits.SendMessages | PermissionBits.EmbedLinks;

/** Indica si un valor tiene la forma de un identificador de Discord. */
export function isSnowflake(value: string | null | undefined): value is string {
  return typeof value === 'string' && SNOWFLAKE_PATTERN.test(value);
}

export interface MessageReference {
  messageId: string;
  /** Solo se conoce cuando se pega un enlace o el par `canal-mensaje`. */
  channelId: string | null;
  /** Solo se conoce cuando se pega un enlace. */
  guildId: string | null;
}

/**
 * Interpreta lo que el usuario pega para identificar un mensaje: el ID del
 * mensaje, el par `canal-mensaje` que copia Discord con Mayús pulsado o el
 * enlace completo al mensaje.
 */
export function parseMessageReference(input: string): MessageReference | null {
  const value = input.trim();

  if (isSnowflake(value)) {
    return { messageId: value, channelId: null, guildId: null };
  }

  const pair = CHANNEL_MESSAGE_PAIR_PATTERN.exec(value);
  if (pair) {
    return { channelId: pair[1]!, messageId: pair[2]!, guildId: null };
  }

  const link = MESSAGE_LINK_PATTERN.exec(value);
  if (link) {
    return { guildId: link[1]!, channelId: link[2]!, messageId: link[3]! };
  }

  return null;
}

/** Enlace público a un mensaje de un servidor. */
export function messageUrl(guildId: string, channelId: string, messageId: string): string {
  return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}

// ---------------------------------------------------------------------------
// Canales

export interface ApiPermissionOverwrite {
  id: string;
  /** 0 = rol, 1 = miembro. */
  type: number;
  allow: string;
  deny: string;
}

export interface ApiChannel {
  id: string;
  type: number;
  name?: string | null;
  position?: number;
  parent_id?: string | null;
  permission_overwrites?: ApiPermissionOverwrite[];
}

export interface ApiRole {
  id: string;
  permissions: string;
}

export interface PermissionContext {
  guildId: string;
  ownerId: string | null;
  roles: ApiRole[];
  member: { userId: string; roles: string[] };
}

/**
 * Calcula los permisos efectivos de un miembro en un canal siguiendo el orden
 * de Discord: permisos base de los roles, después las excepciones de
 * `@everyone`, de los roles del miembro y del propio miembro.
 */
export function computeChannelPermissions(
  channel: Pick<ApiChannel, 'permission_overwrites'>,
  context: PermissionContext,
): bigint {
  if (context.ownerId && context.ownerId === context.member.userId) {
    return ~0n;
  }

  const roleMap = new Map(context.roles.map((role) => [role.id, BigInt(role.permissions)]));
  let base = roleMap.get(context.guildId) ?? 0n;
  for (const roleId of context.member.roles) {
    base |= roleMap.get(roleId) ?? 0n;
  }

  if ((base & ADMINISTRATOR) === ADMINISTRATOR) {
    return ~0n;
  }

  const overwrites = channel.permission_overwrites ?? [];
  let permissions = base;

  const everyone = overwrites.find((entry) => entry.id === context.guildId);
  if (everyone) {
    permissions &= ~BigInt(everyone.deny);
    permissions |= BigInt(everyone.allow);
  }

  let roleAllow = 0n;
  let roleDeny = 0n;
  for (const entry of overwrites) {
    if (entry.type === 0 && context.member.roles.includes(entry.id)) {
      roleAllow |= BigInt(entry.allow);
      roleDeny |= BigInt(entry.deny);
    }
  }
  permissions &= ~roleDeny;
  permissions |= roleAllow;

  const own = overwrites.find((entry) => entry.type === 1 && entry.id === context.member.userId);
  if (own) {
    permissions &= ~BigInt(own.deny);
    permissions |= BigInt(own.allow);
  }

  return permissions;
}

/** El miembro puede ver el canal, escribir y adjuntar embeds. */
export function canSendEmbeds(permissions: bigint): boolean {
  return (permissions & REQUIRED_TO_SEND) === REQUIRED_TO_SEND;
}

export interface SendableChannel {
  id: string;
  name: string;
  type: number;
  /** Nombre de la categoría en la que está el canal, si tiene. */
  category: string | null;
  categoryId: string | null;
}

/**
 * Filtra los canales de texto y de anuncios en los que el bot puede publicar y
 * los ordena como los muestra Discord: primero los que no tienen categoría y
 * después cada categoría por su posición, con sus canales en orden.
 * Sin contexto de permisos se devuelven todos los canales de texto.
 */
export function listSendableChannels(
  channels: ApiChannel[],
  context: PermissionContext | null,
): SendableChannel[] {
  const categories = new Map(
    channels
      .filter((channel) => channel.type === ChannelTypes.GuildCategory)
      .map((channel) => [channel.id, channel]),
  );

  const byPosition = (a: ApiChannel | undefined, b: ApiChannel | undefined): number => {
    const difference = (a?.position ?? 0) - (b?.position ?? 0);
    if (difference !== 0) return difference;
    return compareSnowflakes(a?.id ?? '0', b?.id ?? '0');
  };

  return channels
    .filter((channel) => SENDABLE_TYPES.has(channel.type))
    .filter((channel) => !context || canSendEmbeds(computeChannelPermissions(channel, context)))
    .sort((a, b) => {
      const parentA = a.parent_id ? categories.get(a.parent_id) : undefined;
      const parentB = b.parent_id ? categories.get(b.parent_id) : undefined;
      if (parentA !== parentB) {
        if (!parentA) return -1;
        if (!parentB) return 1;
        return byPosition(parentA, parentB);
      }
      return byPosition(a, b);
    })
    .map((channel) => {
      const parent = channel.parent_id ? categories.get(channel.parent_id) : undefined;
      return {
        id: channel.id,
        name: channel.name ?? channel.id,
        type: channel.type,
        category: parent ? (parent.name ?? parent.id) : null,
        categoryId: parent?.id ?? null,
      };
    });
}

function compareSnowflakes(a: string, b: string): number {
  const left = BigInt(a);
  const right = BigInt(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

// ---------------------------------------------------------------------------
// Mensajes

export interface ApiMessage {
  id: string;
  channel_id: string;
  author?: { id: string; bot?: boolean } | null;
  webhook_id?: string | null;
  embeds?: Array<Record<string, unknown>>;
}

/**
 * Indica si el mensaje lo envió el propio bot. Los mensajes de webhooks se
 * descartan aunque compartan nombre, porque el bot no puede editarlos.
 */
export function isOwnMessage(message: ApiMessage, botUserId: string): boolean {
  return !message.webhook_id && message.author?.id === botUserId;
}

export type EmbedExtraction =
  | { ok: true; draft: EmbedDraft; embed: Record<string, unknown> }
  | { ok: false; error: string };

/**
 * Extrae el primer embed enriquecido de un mensaje. Las vistas previas que
 * Discord genera a partir de enlaces no se consideran embeds editables.
 */
export function extractMessageEmbed(message: ApiMessage): EmbedExtraction {
  const embed = (message.embeds ?? []).find(
    (entry) => entry.type === undefined || entry.type === 'rich',
  );

  if (!embed) {
    return { ok: false, error: 'El mensaje no contiene ningún embed' };
  }

  const { type: _type, ...rest } = embed;
  const parsed = parseEmbedJson(JSON.stringify(rest));
  if (!parsed.ok || !parsed.draft) {
    return { ok: false, error: 'El embed del mensaje no se pudo interpretar' };
  }

  return { ok: true, draft: parsed.draft, embed: rest };
}

/**
 * Cuerpo para crear o editar un mensaje con un embed. Al editar sustituye los
 * embeds y conserva el texto. Las menciones se desactivan para que un embed no
 * pueda notificar a nadie.
 */
export function buildEmbedMessagePayload(embed: Record<string, unknown>): {
  embeds: Array<Record<string, unknown>>;
  allowed_mentions: { parse: string[] };
} {
  return { embeds: [embed], allowed_mentions: { parse: [] } };
}
