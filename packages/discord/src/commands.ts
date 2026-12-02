export type CommandCategory =
  | 'config'
  | 'moderation'
  | 'automod'
  | 'roles'
  | 'content'
  | 'community'
  | 'utilities'
  | 'levels'
  | 'feeds'
  | 'games'
  | 'info';

export interface CommandDefinition {
  /** Nombre del comando de barra. */
  name: string;
  /** Descripción mostrada en Discord. */
  description: string;
  category: CommandCategory;
  /** Permiso de Discord requerido para ejecutarlo, si aplica. */
  requiresPermission?: string;
  /** Indica si el comando está disponible para todos los módulos. */
  module?: string;
  /** Los comandos de moderación se restringen a moderadores por defecto. */
  moderatorOnly?: boolean;
  /** Indica si el bot ya implementa el comando. */
  implemented?: boolean;
}

/**
 * Catálogo de comandos que comparten la web y el bot. La web lo usa para el
 * módulo de configuración de comandos y el bot para registrarlos en Discord.
 */
export const commands: CommandDefinition[] = [
  {
    name: 'help',
    description: 'Muestra la lista de comandos disponibles',
    category: 'info',
    implemented: true,
  },
  {
    name: 'ping',
    description: 'Comprueba la latencia del bot',
    category: 'info',
    implemented: true,
  },
  {
    name: 'config',
    description: 'Consulta la configuración del servidor',
    category: 'config',
    requiresPermission: 'ManageGuild',
    implemented: true,
  },
  {
    name: 'prefix',
    description: 'Gestiona los prefijos de los tags',
    category: 'config',
    requiresPermission: 'ManageGuild',
  },
  {
    name: 'log',
    description: 'Configura el registro de eventos',
    category: 'config',
    requiresPermission: 'ManageGuild',
  },
  {
    name: 'ban',
    description: 'Expulsa a un miembro del servidor',
    category: 'moderation',
    requiresPermission: 'BanMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'kick',
    description: 'Expulsa a un miembro del servidor',
    category: 'moderation',
    requiresPermission: 'KickMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'timeout',
    description: 'Silencia temporalmente a un miembro',
    category: 'moderation',
    requiresPermission: 'ModerateMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'warn',
    description: 'Registra una advertencia para un miembro',
    category: 'moderation',
    requiresPermission: 'ModerateMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'warns',
    description: 'Muestra las advertencias de un miembro',
    category: 'moderation',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'purge',
    description: 'Elimina mensajes de un canal',
    category: 'moderation',
    requiresPermission: 'ManageMessages',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'tag',
    description: 'Gestiona los tags del servidor',
    category: 'content',
  },
  {
    name: 'embed',
    description: 'Crea y edita embeds',
    category: 'content',
    requiresPermission: 'ManageGuild',
  },
  {
    name: 'suggest',
    description: 'Envía una sugerencia',
    category: 'community',
    module: 'suggestions',
  },
  {
    name: 'poll',
    description: 'Crea una encuesta',
    category: 'community',
    requiresPermission: 'ManageGuild',
  },
  {
    name: 'giveaway',
    description: 'Gestiona sorteos',
    category: 'utilities',
    requiresPermission: 'ManageGuild',
  },
  {
    name: 'reminder',
    description: 'Crea y gestiona recordatorios',
    category: 'utilities',
  },
  {
    name: 'rank',
    description: 'Muestra tu nivel en el servidor',
    category: 'levels',
    module: 'levels',
  },
  {
    name: 'leaderboard',
    description: 'Muestra la tabla de niveles',
    category: 'levels',
    module: 'levels',
  },
];

export function getCommand(name: string): CommandDefinition | undefined {
  return commands.find((command) => command.name === name);
}

export function commandsByCategory(): Map<CommandCategory, CommandDefinition[]> {
  const grouped = new Map<CommandCategory, CommandDefinition[]>();
  for (const command of commands) {
    const list = grouped.get(command.category) ?? [];
    list.push(command);
    grouped.set(command.category, list);
  }
  return grouped;
}
