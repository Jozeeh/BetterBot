import type { ChatInputCommandInteraction, RepliableInteraction } from 'discord.js';
import { isModuleEnabled, type GuildModuleKey } from '@betterbot/db/modules';

/** Módulo al que pertenece cada comando de barra que se puede desactivar. */
export const COMMAND_MODULES: Readonly<Record<string, GuildModuleKey>> = {
  log: 'logging',
  ban: 'moderation',
  kick: 'moderation',
  timeout: 'moderation',
  untimeout: 'moderation',
  warn: 'moderation',
  warns: 'moderation',
  purge: 'moderation',
  softban: 'moderation',
  tempban: 'moderation',
  massban: 'moderation',
  report: 'moderation',
  lockdown: 'moderation',
  unlock: 'moderation',
  notes: 'moderation',
  autorole: 'roles',
  timedrole: 'roles',
  temprole: 'roles',
  roles: 'roles',
  rank: 'ranks',
  tag: 'tags',
  embed: 'embeds',
  suggest: 'suggestions',
  poll: 'polls',
  giveaway: 'utilities',
  reminder: 'utilities',
  nivel: 'levels',
  leaderboard: 'levels',
  level: 'levels',
  voicelink: 'voicelink',
};

/**
 * Comandos que no pertenecen a ningún módulo y funcionan siempre: ayuda,
 * diagnóstico, configuración del servidor y consultas informativas.
 */
export const UNGATED_COMMANDS: ReadonlySet<string> = new Set([
  'help',
  'ping',
  'config',
  'prefix',
  'members',
  'avatars',
  'serverinfo',
  'charinfo',
  'permissions',
]);

/** Prefijos de los botones y el módulo que los atiende. */
const COMPONENT_MODULES: Readonly<Record<string, GuildModuleKey>> = {
  giveaway: 'utilities',
  poll: 'polls',
  suggestion: 'suggestions',
  'suggestion-decide': 'suggestions',
};

export const MODULE_LABELS: Readonly<Record<GuildModuleKey, string>> = {
  logging: 'Registros',
  moderation: 'Moderación',
  automod: 'Automod',
  'auto-purge': 'Auto-purge',
  roles: 'Roles',
  ranks: 'Rangos',
  reactionroles: 'Reaction roles',
  tags: 'Tags y triggers',
  embeds: 'Embeds',
  welcome: 'Bienvenidas',
  starboard: 'Starboard',
  feeds: 'Feeds',
  levels: 'Niveles',
  suggestions: 'Sugerencias',
  polls: 'Encuestas',
  utilities: 'Utilidades',
  voicelink: 'Voz y cumpleaños',
};

export function moduleForCommand(name: string): GuildModuleKey | null {
  return COMMAND_MODULES[name] ?? null;
}

export function moduleForComponent(customId: string): GuildModuleKey | null {
  const scope = customId.split(':')[0] ?? '';
  return COMPONENT_MODULES[scope] ?? null;
}

/** Mensaje que recibe quien usa un comando de un módulo desactivado. */
export function disabledModuleMessage(
  botId: string,
  guildDiscordId: string,
  module: GuildModuleKey,
  appUrl = process.env.APP_URL,
): string {
  const where = appUrl
    ? `${appUrl.replace(/\/+$/, '')}/dashboard/${botId}/g/${guildDiscordId}/modules`
    : 'la sección Módulos del panel';
  return `El módulo **${MODULE_LABELS[module]}** está desactivado en este servidor. Un administrador puede activarlo en ${where}.`;
}

export type ModuleCheck = (
  botId: string,
  guildDiscordId: string,
  module: string,
) => Promise<boolean>;

/**
 * Comprueba que el módulo de la interacción esté activo. Si no lo está,
 * responde con un aviso efímero y devuelve `false` para que no se ejecute.
 */
export async function ensureModuleEnabled(
  botId: string,
  interaction: Pick<RepliableInteraction, 'guildId' | 'reply'>,
  module: GuildModuleKey | null,
  check: ModuleCheck = isModuleEnabled,
): Promise<boolean> {
  if (!module || !interaction.guildId) {
    return true;
  }
  if (await check(botId, interaction.guildId, module)) {
    return true;
  }
  await interaction.reply({
    content: disabledModuleMessage(botId, interaction.guildId, module),
    ephemeral: true,
  });
  return false;
}

/** Atajo para comandos de barra. */
export function ensureCommandModule(
  botId: string,
  interaction: Pick<ChatInputCommandInteraction, 'guildId' | 'reply' | 'commandName'>,
  check: ModuleCheck = isModuleEnabled,
): Promise<boolean> {
  return ensureModuleEnabled(botId, interaction, moduleForCommand(interaction.commandName), check);
}
