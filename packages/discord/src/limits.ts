/**
 * Permisos de Discord usados por la invitación del bot. Se declaran como bits
 * para poder construir el enlace de autorización sin depender de discord.js.
 */
export const PermissionBits = {
  ViewChannel: 1n << 10n,
  SendMessages: 1n << 11n,
  ManageMessages: 1n << 13n,
  EmbedLinks: 1n << 14n,
  AttachFiles: 1n << 15n,
  ReadMessageHistory: 1n << 16n,
  AddReactions: 1n << 6n,
  UseExternalEmojis: 1n << 18n,
  ManageChannels: 1n << 4n,
  ManageRoles: 1n << 28n,
  KickMembers: 1n << 1n,
  BanMembers: 1n << 2n,
  ModerateMembers: 1n << 40n,
  ManageNicknames: 1n << 27n,
  ManageGuild: 1n << 5n,
  ManageWebhooks: 1n << 29n,
  ViewAuditLog: 1n << 7n,
  CreateInstantInvite: 1n << 0n,
} as const;

const DEFAULT_PERMISSIONS: bigint[] = [
  PermissionBits.ViewChannel,
  PermissionBits.SendMessages,
  PermissionBits.ManageMessages,
  PermissionBits.EmbedLinks,
  PermissionBits.AttachFiles,
  PermissionBits.ReadMessageHistory,
  PermissionBits.AddReactions,
  PermissionBits.UseExternalEmojis,
  PermissionBits.ManageChannels,
  PermissionBits.ManageRoles,
  PermissionBits.KickMembers,
  PermissionBits.BanMembers,
  PermissionBits.ModerateMembers,
  PermissionBits.ManageNicknames,
  PermissionBits.ManageGuild,
  PermissionBits.ViewAuditLog,
  PermissionBits.CreateInstantInvite,
];

export function calculatePermissions(bits: bigint[] = DEFAULT_PERMISSIONS): string {
  const combined = bits.reduce((total, bit) => total | bit, 0n);
  return combined.toString();
}

export function buildInviteUrl(
  clientId: string,
  permissions: bigint[] = DEFAULT_PERMISSIONS,
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    scope: 'bot applications.commands',
    permissions: calculatePermissions(permissions),
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

/**
 * Límites de la API de Discord que condicionan la interfaz.
 */
export const DiscordLimits = {
  messageContent: 2000,
  embedTitle: 256,
  embedDescription: 4096,
  embedFields: 25,
  embedFieldName: 256,
  embedFieldValue: 1024,
  embedFooter: 2048,
  embedAuthor: 256,
  embedTotal: 6000,
  embedsPerMessage: 10,
  reactionsPerMessage: 20,
  componentsPerRow: 5,
  componentRows: 5,
  selectOptions: 25,
  slashCommandsGlobal: 100,
  slashCommandsGuild: 100,
  tagContent: 25000,
  prefixes: 15,
  uploadSizeMb: 25,
} as const;

export const MAX_ROLES_PER_MESSAGE = DiscordLimits.reactionsPerMessage;
export const MAX_ROLES_PER_SELECT = DiscordLimits.selectOptions * DiscordLimits.componentRows;
