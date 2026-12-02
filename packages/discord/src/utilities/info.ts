/** Permisos que se muestran en los listados, con su etiqueta legible. */
export const PERMISSION_LABELS: Record<string, string> = {
  Administrator: 'Administrador',
  ManageGuild: 'Gestionar servidor',
  ManageRoles: 'Gestionar roles',
  ManageChannels: 'Gestionar canales',
  ManageMessages: 'Gestionar mensajes',
  ManageNicknames: 'Gestionar apodos',
  ManageWebhooks: 'Gestionar webhooks',
  ManageEmojisAndStickers: 'Gestionar emojis',
  KickMembers: 'Expulsar miembros',
  BanMembers: 'Banear miembros',
  ModerateMembers: 'Aislar miembros',
  ViewAuditLog: 'Ver registro de auditoría',
  ViewChannel: 'Ver canales',
  SendMessages: 'Enviar mensajes',
  EmbedLinks: 'Insertar enlaces',
  AttachFiles: 'Adjuntar archivos',
  ReadMessageHistory: 'Leer historial',
  AddReactions: 'Añadir reacciones',
  UseExternalEmojis: 'Usar emojis externos',
  MentionEveryone: 'Mencionar a todos',
  CreateInstantInvite: 'Crear invitaciones',
  MoveMembers: 'Mover miembros en voz',
  MuteMembers: 'Silenciar en voz',
  DeafenMembers: 'Ensordecer en voz',
  PrioritySpeaker: 'Prioridad de palabra',
};

export interface PermissionSummary {
  /** Permisos concedidos, con etiqueta legible. */
  granted: string[];
  /** Permisos importantes que faltan. */
  missing: string[];
  /** Indica si el miembro es administrador. */
  administrator: boolean;
}

/** Permisos que el bot necesita para funcionar; se avisan si faltan. */
export const BOT_REQUIRED_PERMISSIONS = [
  'ViewChannel',
  'SendMessages',
  'ManageMessages',
  'EmbedLinks',
  'AttachFiles',
  'ReadMessageHistory',
  'AddReactions',
  'ManageRoles',
  'KickMembers',
  'BanMembers',
  'ModerateMembers',
  'ManageChannels',
];

/**
 * Resume los permisos concedidos. Con `Administrator` Discord concede todo, por
 * lo que se informa de ello en lugar de enumerar decenas de permisos.
 */
export function summarizePermissions(permissionNames: string[]): PermissionSummary {
  const granted = new Set(permissionNames);
  const administrator = granted.has('Administrator');

  const grantedLabels = permissionNames
    .filter((name) => name !== 'Administrator')
    .map((name) => PERMISSION_LABELS[name] ?? name)
    .sort((left, right) => left.localeCompare(right, 'es'));

  const missing = BOT_REQUIRED_PERMISSIONS.filter((name) => !granted.has(name)).map(
    (name) => PERMISSION_LABELS[name] ?? name,
  );

  return { granted: grantedLabels, missing, administrator };
}

/** Divide una lista de permisos en bloques que caben en un campo de embed. */
export function chunkPermissionLabels(labels: string[], maxLength = 1000): string[] {
  if (labels.length === 0) {
    return [];
  }

  const chunks: string[] = [];
  let current = '';

  for (const label of labels) {
    const line = `• ${label}`;
    if (current.length + line.length + 1 > maxLength) {
      chunks.push(current);
      current = line;
      continue;
    }
    current = current.length > 0 ? `${current}\n${line}` : line;
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

export interface ServerInfoInput {
  name: string;
  id: string;
  ownerId: string | null;
  memberCount: number;
  channelCount: number;
  roleCount: number;
  emojiCount: number;
  boostLevel: number;
  boostCount: number;
  createdAt: number;
  verificationLevel: string;
}

/** Comprime los datos del servidor en líneas listas para un embed. */
export function formatServerInfo(input: ServerInfoInput, now = Date.now()): string[] {
  const ageDays = Math.max(0, Math.floor((now - input.createdAt) / 86_400_000));

  return [
    `**Nombre:** ${input.name}`,
    `**ID:** ${input.id}`,
    `**Propietario:** ${input.ownerId ? `<@${input.ownerId}>` : 'Desconocido'}`,
    `**Creado:** <t:${Math.floor(input.createdAt / 1000)}:R> (${ageDays} días)`,
    `**Miembros:** ${input.memberCount}`,
    `**Canales:** ${input.channelCount}`,
    `**Roles:** ${input.roleCount}`,
    `**Emojis:** ${input.emojiCount}`,
    `**Nivel de verificación:** ${input.verificationLevel}`,
    `**Mejoras:** nivel ${input.boostLevel} (${input.boostCount} mejora${input.boostCount === 1 ? '' : 's'})`,
  ];
}

export interface CharacterInfo {
  character: string;
  codePoint: string;
  name: string;
  category: string;
}

/**
 * Describe hasta `limit` caracteres con su punto de código. Los emojis con
 * secuencias compuestas se tratan como un único grafema gracias a
 * `Intl.Segmenter`, de modo que una familia emoji no aparece como cinco.
 */
export function describeCharacters(input: string, limit = 15): CharacterInfo[] {
  const characters = segmentGraphemes(input).slice(0, Math.max(1, limit));

  return characters.map((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    const hex = codePoint.toString(16).toUpperCase().padStart(4, '0');

    return {
      character,
      codePoint: `U+${hex} (${codePoint})`,
      name: characterName(character),
      category: characterCategory(codePoint),
    };
  });
}

function segmentGraphemes(input: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('es', { granularity: 'grapheme' });
    return [...segmenter.segment(input)].map((entry) => entry.segment);
  }
  return [...input];
}

function characterCategory(codePoint: number): string {
  if (codePoint < 0x20) return 'Control';
  if (codePoint < 0x7f) return 'ASCII';
  if (codePoint >= 0x1f300 && codePoint <= 0x1faff) return 'Emoji';
  if (codePoint >= 0x4e00 && codePoint <= 0x9fff) return 'CJK';
  if (codePoint >= 0x0400 && codePoint <= 0x04ff) return 'Cirílico';
  if (codePoint >= 0x0300 && codePoint <= 0x036f) return 'Diacrítico';
  return 'Unicode';
}

function characterName(character: string): string {
  if (character === ' ') return 'espacio';
  if (character === '\n') return 'salto de línea';
  if (character === '\t') return 'tabulador';
  return character;
}
