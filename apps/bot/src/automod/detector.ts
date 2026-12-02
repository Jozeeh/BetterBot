import type { Client, Message, GuildMember } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import {
  evaluateMessage,
  parsePunishments,
  type EnabledRule,
  type MessageSnapshot,
  type Punishment,
} from '@betterbot/discord';
import { applyPunishments } from './punish';

interface GuildAutomodConfig {
  guildRecordId: string;
  rules: EnabledRule[];
  /** Castigos de cada regla, indexados por su clave. */
  punishments: Map<string, Punishment[]>;
  /** Castigo propio de cada canal trampa. */
  honeypotPunishments: Map<string, Punishment[]>;
  whitelistedChannels: Set<string>;
  whitelistedRoles: Set<string>;
  mediaOnlyChannels: Set<string>;
  logChannelId: string | null;
  loadedAt: number;
}

const CACHE_TTL_MS = 60_000;
const HISTORY_SIZE = 50;
/** Antigüedad a partir de la cual se descarta el historial de un autor. */
const HISTORY_MAX_AGE_MS = 15 * 60_000;
/** Cada cuántas inserciones se purga el historial caducado. */
const HISTORY_PRUNE_EVERY = 500;
const DEFAULT_PUNISHMENTS: Punishment[] = [{ type: 'delete' }];

/**
 * Castigos aplicables a una regla. Una regla sin castigos válidos borra el
 * mensaje, que es la acción mínima que describe cada regla.
 */
export function punishmentsFor(raw: string): Punishment[] {
  const parsed = parsePunishments(raw);
  return parsed.length > 0 ? parsed : DEFAULT_PUNISHMENTS;
}

/**
 * Detecta infracciones en los mensajes y aplica los castigos configurados.
 * La configuración se cachea por servidor para no consultar la base de datos en
 * cada mensaje, con una vida de un minuto.
 */
export class AutomodDetector {
  private readonly botId: string;
  private readonly cache = new Map<string, GuildAutomodConfig>();
  private readonly history = new Map<string, MessageSnapshot[]>();
  private pushes = 0;

  constructor(botId: string) {
    this.botId = botId;
  }

  invalidate(guildDiscordId?: string): void {
    if (guildDiscordId) {
      this.cache.delete(guildDiscordId);
      return;
    }
    this.cache.clear();
  }

  async handle(message: Message, _client: Client): Promise<void> {
    if (!message.guildId || message.author.bot || !message.guild) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, message.guildId, 'automod'))) {
      return;
    }

    const config = await this.getConfig(message.guildId);
    if (!config) {
      return;
    }
    if (
      config.rules.length === 0 &&
      config.honeypotPunishments.size === 0 &&
      config.mediaOnlyChannels.size === 0
    ) {
      return;
    }

    const snapshot: MessageSnapshot = {
      content: message.content ?? '',
      attachmentCount: message.attachments.size,
      mentionCount: message.mentions.users.size,
      roleMentionCount: message.mentions.roles.size,
      authorId: message.author.id,
      channelId: message.channelId,
      timestamp: message.createdTimestamp,
      isBot: message.author.bot,
    };

    const recent = this.getHistory(message.guildId, message.channelId, message.author.id);
    const member = message.member ?? (await this.fetchMember(message));

    const whitelisted =
      config.whitelistedChannels.has(message.channelId) ||
      (member ? this.hasWhitelistedRole(member, config.whitelistedRoles) : false);

    const honeypot = config.honeypotPunishments.get(message.channelId);
    if (honeypot) {
      await message.delete().catch(() => undefined);
      if (member) {
        await applyPunishments({
          botId: this.botId,
          guildRecordId: config.guildRecordId,
          message,
          member,
          violation: { rule: 'honeypot', reason: 'mensaje en canal trampa' },
          punishments: honeypot,
          logChannelId: config.logChannelId,
        });
      }
      return;
    }

    if (config.mediaOnlyChannels.has(message.channelId)) {
      const hasMedia = message.attachments.size > 0 || /https?:\/\//i.test(snapshot.content);
      if (!hasMedia) {
        await message.delete().catch(() => undefined);
        return;
      }
    }

    if (config.rules.length === 0) {
      return;
    }

    const violations = evaluateMessage({
      message: snapshot,
      rules: config.rules,
      recentMessages: recent,
      whitelisted,
    });

    this.pushHistory(message.guildId, snapshot);

    if (violations.length === 0) {
      return;
    }

    for (const violation of violations) {
      const outcome = await applyPunishments({
        botId: this.botId,
        guildRecordId: config.guildRecordId,
        message,
        member,
        violation,
        punishments: config.punishments.get(violation.rule) ?? DEFAULT_PUNISHMENTS,
        logChannelId: config.logChannelId,
      });

      if (config.logChannelId && outcome.applied.length > 0) {
        const channel = await message.guild.channels.fetch(config.logChannelId).catch(() => null);
        if (channel?.isTextBased() && 'send' in channel) {
          await channel
            .send(
              `Automod: <@${message.author.id}> en <#${message.channelId}> — ${violation.reason}. ` +
                `Aplicado: ${outcome.applied.join(', ')}.`,
            )
            .catch(() => undefined);
        }
      }
    }
  }

  private hasWhitelistedRole(member: GuildMember, roles: Set<string>): boolean {
    if (roles.size === 0) {
      return false;
    }
    return member.roles.cache.some((role) => roles.has(role.id));
  }

  private async fetchMember(message: Message): Promise<GuildMember | null> {
    if (!message.guild) {
      return null;
    }
    return message.guild.members.fetch(message.author.id).catch(() => null);
  }

  private historyKey(guildId: string, channelId: string, authorId: string): string {
    return `${guildId}:${channelId}:${authorId}`;
  }

  private getHistory(guildId: string, channelId: string, authorId: string): MessageSnapshot[] {
    return this.history.get(this.historyKey(guildId, channelId, authorId)) ?? [];
  }

  private pushHistory(guildId: string, snapshot: MessageSnapshot): void {
    const key = this.historyKey(guildId, snapshot.channelId, snapshot.authorId);
    const list = this.history.get(key) ?? [];
    list.push(snapshot);
    if (list.length > HISTORY_SIZE) {
      list.splice(0, list.length - HISTORY_SIZE);
    }
    this.history.set(key, list);

    this.pushes += 1;
    if (this.pushes % HISTORY_PRUNE_EVERY === 0) {
      this.pruneHistory(Date.now());
    }
  }

  /** Elimina el historial de autores sin actividad reciente. */
  pruneHistory(now: number): void {
    for (const [key, list] of this.history) {
      const last = list[list.length - 1];
      if (!last || now - last.timestamp > HISTORY_MAX_AGE_MS) {
        this.history.delete(key);
      }
    }
  }

  get historySize(): number {
    return this.history.size;
  }

  private async getConfig(guildDiscordId: string): Promise<GuildAutomodConfig | null> {
    const cached = this.cache.get(guildDiscordId);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
      return cached;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildDiscordId },
      select: { id: true },
    });

    if (!guild) {
      return null;
    }

    const [rules, filters, honeypots, logConfig] = await Promise.all([
      prisma.automodRule.findMany({ where: { botId: this.botId, guildId: guild.id } }),
      prisma.automodFilter.findMany({ where: { botId: this.botId, guildId: guild.id } }),
      prisma.automodHoneypot.findMany({ where: { botId: this.botId, guildId: guild.id } }),
      prisma.logConfig.findUnique({ where: { guildId: guild.id } }),
    ]);

    const enabled: EnabledRule[] = [];
    const punishments = new Map<string, Punishment[]>();
    const mediaOnlyChannels = new Set<string>();
    const honeypotPunishments = new Map(
      honeypots.map((entry) => [entry.channelId, punishmentsFor(entry.punishment)] as const),
    );

    for (const rule of rules) {
      if (!rule.enabled) {
        continue;
      }

      if (rule.rule === 'mediaOnly') {
        const config = (rule.config ?? {}) as { channels?: string[] };
        for (const channelId of config.channels ?? []) {
          mediaOnlyChannels.add(channelId);
        }
        continue;
      }

      const values = filters
        .filter((filter) => filter.rule === rule.rule)
        .map((filter) => filter.value);

      enabled.push({
        key: rule.rule,
        threshold: rule.rate ?? undefined,
        windowSeconds: rule.per ?? undefined,
        values,
      });

      punishments.set(rule.rule, punishmentsFor(rule.punishment));
    }

    const whitelistedChannels = new Set(
      filters.filter((entry) => entry.kind === 'channel').map((entry) => entry.value),
    );
    const whitelistedRoles = new Set(
      filters.filter((entry) => entry.kind === 'role').map((entry) => entry.value),
    );

    const config: GuildAutomodConfig = {
      guildRecordId: guild.id,
      rules: enabled,
      punishments,
      whitelistedChannels,
      whitelistedRoles,
      mediaOnlyChannels,
      honeypotPunishments,
      logChannelId: logConfig?.channelId ?? null,
      loadedAt: Date.now(),
    };

    this.cache.set(guildDiscordId, config);
    return config;
  }
}
