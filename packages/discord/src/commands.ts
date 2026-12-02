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
    implemented: true,
  },
  {
    name: 'log',
    description: 'Configura el registro de eventos',
    category: 'config',
    requiresPermission: 'ManageGuild',
    implemented: true,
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
    implemented: true,
  },
  {
    name: 'embed',
    description: 'Crea y edita embeds',
    category: 'content',
    requiresPermission: 'ManageGuild',
    implemented: true,
  },
  {
    name: 'suggest',
    description: 'Envía una sugerencia',
    category: 'community',
    module: 'suggestions',
    implemented: true,
  },
  {
    name: 'poll',
    description: 'Crea una encuesta',
    category: 'community',
    requiresPermission: 'ManageGuild',
    implemented: true,
  },
  {
    name: 'giveaway',
    description: 'Gestiona sorteos',
    category: 'utilities',
    requiresPermission: 'ManageGuild',
    implemented: true,
  },
  {
    name: 'reminder',
    description: 'Crea y gestiona recordatorios',
    category: 'utilities',
    implemented: true,
  },
  {
    name: 'rank',
    description: 'Muestra y gestiona los rangos del servidor',
    category: 'roles',
    requiresPermission: 'ManageRoles',
    implemented: true,
  },
  {
    name: 'roles',
    description: 'Añade o quita un rol a un grupo de miembros',
    category: 'roles',
    requiresPermission: 'ManageRoles',
    implemented: true,
  },
  {
    name: 'leaderboard',
    description: 'Muestra la tabla de niveles',
    category: 'levels',
    module: 'levels',
    implemented: true,
  },
  {
    name: 'nivel',
    description: 'Muestra tu nivel en el servidor',
    category: 'levels',
    module: 'levels',
    implemented: true,
  },
  {
    name: 'autorole',
    description: 'Gestiona los roles que se asignan al entrar',
    category: 'roles',
    requiresPermission: 'ManageRoles',
    implemented: true,
  },
  {
    name: 'timedrole',
    description: 'Gestiona los roles que se asignan tras un tiempo',
    category: 'roles',
    requiresPermission: 'ManageRoles',
    implemented: true,
  },
  {
    name: 'temprole',
    description: 'Asigna un rol durante un tiempo limitado',
    category: 'roles',
    requiresPermission: 'ManageRoles',
    implemented: true,
  },
  {
    name: 'level',
    description: 'Configura el sistema de niveles',
    category: 'levels',
    requiresPermission: 'ManageGuild',
    module: 'levels',
    implemented: true,
  },
  {
    name: 'untimeout',
    description: 'Retira el aislamiento temporal de un miembro',
    category: 'moderation',
    requiresPermission: 'ModerateMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'softban',
    description: 'Expulsa y desbanea al instante para borrar sus mensajes',
    category: 'moderation',
    requiresPermission: 'BanMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'tempban',
    description: 'Banea a un miembro durante un tiempo limitado',
    category: 'moderation',
    requiresPermission: 'BanMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'massban',
    description: 'Banea a varios usuarios por identificador',
    category: 'moderation',
    requiresPermission: 'BanMembers',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'report',
    description: 'Envía un reporte al equipo de moderación',
    category: 'moderation',
    implemented: true,
  },
  {
    name: 'lockdown',
    description: 'Bloquea el canal o el servidor a los miembros',
    category: 'moderation',
    requiresPermission: 'ManageChannels',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'unlock',
    description: 'Reabre el canal o el servidor',
    category: 'moderation',
    requiresPermission: 'ManageChannels',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'notes',
    description: 'Gestiona las notas internas de un miembro',
    category: 'moderation',
    requiresPermission: 'ManageRoles',
    moderatorOnly: true,
    implemented: true,
  },
  {
    name: 'members',
    description: 'Listados de miembros por antigüedad y entrada',
    category: 'info',
    implemented: true,
  },
  {
    name: 'avatars',
    description: 'Muestra los avatares de un miembro',
    category: 'info',
    implemented: true,
  },
  {
    name: 'serverinfo',
    description: 'Muestra información del servidor',
    category: 'info',
    implemented: true,
  },
  {
    name: 'charinfo',
    description: 'Muestra información sobre los caracteres de un texto',
    category: 'info',
    implemented: true,
  },
  {
    name: 'permissions',
    description: 'Muestra los permisos de un miembro o del bot',
    category: 'info',
    implemented: true,
  },
  {
    name: 'voicelink',
    description: 'Gestiona los roles vinculados a canales de voz',
    category: 'roles',
    requiresPermission: 'ManageRoles',
    implemented: true,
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
