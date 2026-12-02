import { prisma } from './client';

/**
 * Módulos que se activan o desactivan por servidor. La clave coincide con la
 * columna `module` de `module_settings` y con la ruta de su página en el panel.
 */
export const GUILD_MODULE_KEYS = [
  'logging',
  'moderation',
  'automod',
  'auto-purge',
  'roles',
  'ranks',
  'reactionroles',
  'tags',
  'embeds',
  'welcome',
  'starboard',
  'feeds',
  'levels',
  'suggestions',
  'polls',
  'utilities',
  'voicelink',
] as const;

export type GuildModuleKey = (typeof GUILD_MODULE_KEYS)[number];

/**
 * Módulos que se consideran siempre activos. El núcleo de moderación (ban,
 * kick, timeout, warns, purge y casos) es imprescindible para administrar un
 * servidor y no debe quedar inutilizado por una configuración por defecto, de
 * modo que no se puede desactivar. Los comandos básicos (`help`, `ping`,
 * `config`, `prefix`) y los informativos no pertenecen a ningún módulo y
 * tampoco se filtran.
 */
export const ALWAYS_ENABLED_MODULES: ReadonlySet<GuildModuleKey> = new Set(['moderation']);

/**
 * Tiempo que un proceso reutiliza el estado de un módulo. El panel y el bot son
 * procesos distintos: este valor es lo que tarda un cambio del panel en llegar
 * al bot, por eso es corto.
 */
export const MODULE_CACHE_TTL_MS = 10_000;

/** Entradas a partir de las cuales se purgan las caducadas. */
const MAX_CACHE_ENTRIES = 10_000;

export function isGuildModuleKey(value: string): value is GuildModuleKey {
  return (GUILD_MODULE_KEYS as readonly string[]).includes(value);
}

export function isAlwaysEnabled(module: string): boolean {
  return ALWAYS_ENABLED_MODULES.has(module as GuildModuleKey);
}

export interface ModuleGateLoaders {
  /** Estado guardado del módulo en un servidor de Discord, o `null` si no hay fila. */
  loadSetting(botId: string, guildDiscordId: string, module: string): Promise<boolean | null>;
  /** Identificadores internos de los servidores con el módulo activo. */
  loadEnabledGuilds(botId: string | null, module: string): Promise<string[]>;
}

export interface ModuleGateOptions {
  ttlMs?: number;
  now?: () => number;
}

interface CacheEntry<T> {
  value: Promise<T>;
  expiresAt: number;
}

export interface ModuleGate {
  isEnabled(botId: string, guildDiscordId: string, module: string): Promise<boolean>;
  enabledGuildIds(botId: string | null, module: string): Promise<string[]>;
  invalidate(botId?: string, guildDiscordId?: string): void;
}

/**
 * Crea una comprobación de módulos con caché en memoria. Las consultas
 * simultáneas para la misma clave comparten la misma promesa, de modo que una
 * ráfaga de mensajes provoca como mucho una consulta por intervalo.
 */
export function createModuleGate(
  loaders: ModuleGateLoaders,
  options: ModuleGateOptions = {},
): ModuleGate {
  const ttlMs = options.ttlMs ?? MODULE_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const settings = new Map<string, CacheEntry<boolean>>();
  const guildLists = new Map<string, CacheEntry<string[]>>();

  function cached<T>(
    cache: Map<string, CacheEntry<T>>,
    key: string,
    load: () => Promise<T>,
  ): Promise<T> {
    const current = now();
    const hit = cache.get(key);
    if (hit && hit.expiresAt > current) {
      return hit.value;
    }

    if (cache.size >= MAX_CACHE_ENTRIES) {
      for (const [entryKey, entry] of cache) {
        if (entry.expiresAt <= current) {
          cache.delete(entryKey);
        }
      }
    }

    const value = load();
    cache.set(key, { value, expiresAt: current + ttlMs });
    // Un error no se cachea: la siguiente llamada vuelve a consultar.
    value.catch(() => {
      if (cache.get(key)?.value === value) {
        cache.delete(key);
      }
    });
    return value;
  }

  return {
    async isEnabled(botId, guildDiscordId, module) {
      if (isAlwaysEnabled(module)) {
        return true;
      }
      const key = `${botId}:${guildDiscordId}:${module}`;
      // La ausencia de fila equivale a desactivado.
      return cached(settings, key, async () =>
        Boolean(await loaders.loadSetting(botId, guildDiscordId, module)),
      );
    },

    async enabledGuildIds(botId, module) {
      return cached(guildLists, `${botId ?? '*'}:${module}`, () =>
        loaders.loadEnabledGuilds(botId, module),
      );
    },

    invalidate(botId, guildDiscordId) {
      if (!botId) {
        settings.clear();
        guildLists.clear();
        return;
      }
      const prefix = guildDiscordId ? `${botId}:${guildDiscordId}:` : `${botId}:`;
      for (const key of settings.keys()) {
        if (key.startsWith(prefix)) {
          settings.delete(key);
        }
      }
      for (const key of guildLists.keys()) {
        if (key.startsWith(`${botId}:`) || key.startsWith('*:')) {
          guildLists.delete(key);
        }
      }
    },
  };
}

const defaultGate = createModuleGate({
  async loadSetting(botId, guildDiscordId, module) {
    const setting = await prisma.moduleSetting.findFirst({
      where: { botId, module, guild: { botId, discordId: guildDiscordId } },
      select: { enabled: true },
    });
    return setting?.enabled ?? null;
  },
  async loadEnabledGuilds(botId, module) {
    const rows = await prisma.moduleSetting.findMany({
      where: { module, enabled: true, ...(botId ? { botId } : {}) },
      select: { guildId: true },
    });
    return rows.map((row) => row.guildId);
  },
});

/**
 * Indica si un módulo está activo en un servidor. `guildDiscordId` es el
 * identificador de Discord del servidor. Un servidor sin ajuste guardado tiene
 * el módulo desactivado, salvo los módulos imprescindibles.
 */
export function isModuleEnabled(
  botId: string,
  guildDiscordId: string,
  module: string,
): Promise<boolean> {
  return defaultGate.isEnabled(botId, guildDiscordId, module);
}

/**
 * Identificadores internos (`guilds.id`) de los servidores con el módulo
 * activo. Con `botId` nulo incluye los servidores de todos los bots, para los
 * procesos que atienden a la instancia completa como el worker.
 */
export function enabledGuildIds(botId: string | null, module: string): Promise<string[]> {
  return defaultGate.enabledGuildIds(botId, module);
}

/** Descarta el estado cacheado en este proceso tras cambiar un ajuste. */
export function invalidateModuleCache(botId?: string, guildDiscordId?: string): void {
  defaultGate.invalidate(botId, guildDiscordId);
}
