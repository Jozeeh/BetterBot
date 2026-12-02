import type { Prisma } from '../generated/postgresql/index.js';

/**
 * Ámbito de datos de una operación. Ningún repositorio puede ejecutar una
 * consulta sin declarar a qué bot pertenece, lo que impide cruzar datos entre
 * bots distintos que compartan servidores de Discord.
 */
export interface Scope {
  readonly botId: string;
  readonly guildId?: string;
}

export function scope(botId: string, guildId?: string): Scope {
  if (!botId.trim()) {
    throw new Error('El ámbito requiere un botId');
  }
  return guildId ? { botId, guildId } : { botId };
}

/**
 * Filtro obligatorio para tablas de ámbito de bot.
 */
export function botWhere<T extends Prisma.JsonObject>(s: Scope): Prisma.JsonObject {
  return { botId: s.botId };
}

/**
 * Filtro obligatorio para tablas de ámbito de servidor dentro de un bot.
 */
export function guildWhere(s: Scope): Prisma.JsonObject {
  if (!s.guildId) {
    throw new Error('La operación requiere un guildId');
  }
  return { botId: s.botId, guildId: s.guildId };
}
