import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import type { Client } from 'discord.js';
import { createBudget, consumeBudget, planPolling, decryptSecret } from '@betterbot/core';
import { logger } from '../logger';
import { FeedService } from './service';
import {
  buildTwitchStreamsQuery,
  buildYouTubeQuery,
  parseTwitchStreams,
  parseTwitchToken,
  parseYouTubeSearch,
} from './social-parse';

export type FetchLike = typeof fetch;

export interface SocialPollerOptions {
  /** Permite inyectar un cliente HTTP en pruebas. */
  fetchImpl?: FetchLike;
  twitchTokenUrl?: string;
  twitchStreamsUrl?: string;
  youtubeSearchUrl?: string;
  /** Límite de cuota por ventana para poder agotarlo en pruebas. */
  twitchLimit?: number;
  youtubeLimit?: number;
}

export function applySocialTemplate(template: string, values: Record<string, string>): string {
  let output = template;
  for (const [key, value] of Object.entries(values)) {
    output = output.replace(new RegExp(`\\{${key}\\}`, 'gi'), value);
  }
  return output.slice(0, 1900);
}

/**
 * Comprueba el estado de las suscripciones de Twitch y YouTube. La cuota se
 * reparte entre todas las suscripciones mediante un presupuesto por ventana y
 * se consulta en lotes de 100 canales, que es el máximo de Helix.
 */
export class SocialPoller {
  private readonly botId: string;
  private readonly feeds: FeedService;
  private readonly fetchImpl: FetchLike;
  private readonly twitchTokenUrl: string;
  private readonly twitchStreamsUrl: string;
  private readonly youtubeSearchUrl: string;
  private readonly twitchBudget;
  private readonly youtubeBudget;
  private twitchToken: { value: string; expiresAt: number } | null = null;

  constructor(botId: string, feeds: FeedService, options: SocialPollerOptions = {}) {
    this.botId = botId;
    this.feeds = feeds;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.twitchTokenUrl = options.twitchTokenUrl ?? 'https://id.twitch.tv/oauth2/token';
    this.twitchStreamsUrl = options.twitchStreamsUrl ?? 'https://api.twitch.tv/helix/streams';
    this.youtubeSearchUrl =
      options.youtubeSearchUrl ?? 'https://www.googleapis.com/youtube/v3/search';
    this.twitchBudget = createBudget(options.twitchLimit ?? 60, 60_000);
    this.youtubeBudget = createBudget(options.youtubeLimit ?? 100, 24 * 60 * 60 * 1000);
  }

  private async readSecret<T>(service: string): Promise<T | null> {
    const credential = await prisma.integrationCredential.findFirst({
      where: { service, botId: null },
    });
    const appKey = process.env.APP_KEY;

    if (!credential || !appKey) {
      return null;
    }

    try {
      return JSON.parse(decryptSecret(credential.secretEnc, appKey)) as T;
    } catch {
      return null;
    }
  }

  private async getTwitchToken(): Promise<string | null> {
    if (this.twitchToken && this.twitchToken.expiresAt > Date.now()) {
      return this.twitchToken.value;
    }

    const secrets = await this.readSecret<{ clientId?: string; clientSecret?: string }>('twitch');
    if (!secrets?.clientId || !secrets.clientSecret) {
      return null;
    }

    const params = new URLSearchParams({
      client_id: secrets.clientId,
      client_secret: secrets.clientSecret,
      grant_type: 'client_credentials',
    });

    const response = await this.fetchImpl(`${this.twitchTokenUrl}?${params.toString()}`, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);

    if (!response?.ok) {
      return null;
    }

    const token = parseTwitchToken(await response.json());
    if (!token) {
      return null;
    }

    this.twitchToken = token;
    return token.value;
  }

  async pollTwitch(client: Client): Promise<{ checked: number; announced: number }> {
    const guildIds = await enabledGuildIds(this.botId, 'feeds');
    const subs = await prisma.socialSubscription.findMany({
      where: { botId: this.botId, guildId: { in: guildIds }, platform: 'twitch', enabled: true },
      orderBy: { createdAt: 'asc' },
    });

    if (subs.length === 0) {
      return { checked: 0, announced: 0 };
    }

    const plan = planPolling(
      subs.map((sub) => sub.account),
      100,
      this.twitchBudget.limit - this.twitchBudget.used,
    );

    if (plan.batch.length === 0) {
      return { checked: 0, announced: 0 };
    }

    const token = await this.getTwitchToken();
    const secrets = await this.readSecret<{ clientId?: string }>('twitch');

    if (!token || !secrets?.clientId) {
      return { checked: 0, announced: 0 };
    }

    if (!consumeBudget(this.twitchBudget)) {
      return { checked: 0, announced: 0 };
    }

    const query = buildTwitchStreamsQuery(plan.batch, 100);
    const response = await this.fetchImpl(`${this.twitchStreamsUrl}?${query}`, {
      headers: {
        'client-id': secrets.clientId,
        authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);

    if (!response?.ok) {
      return { checked: plan.batch.length, announced: 0 };
    }

    const live = parseTwitchStreams(await response.json());
    const pending = new Set(plan.batch.map((login) => login.toLowerCase()));

    let announced = 0;

    for (const sub of subs) {
      const key = sub.account.toLowerCase();
      if (!pending.has(key)) {
        continue;
      }

      const stream = live.get(key);
      const isLive = Boolean(stream);

      if (isLive && !sub.liveState && stream) {
        const guild = await prisma.guild.findUnique({
          where: { id: sub.guildId },
          select: { discordId: true },
        });

        if (guild) {
          const feedRole = await this.feeds.roleForChannel(guild.discordId, sub.channelId);
          const content = applySocialTemplate(
            sub.template ?? '{name} está en directo jugando a {game}',
            {
              name: stream.displayName,
              game: stream.game,
              title: stream.title,
              url: stream.url,
            },
          );

          const published = await this.feeds.publishWithRole(
            client,
            guild.discordId,
            sub.channelId,
            feedRole?.roleId ?? null,
            content,
          );

          if (published) {
            announced += 1;
          }
        }
      }

      if (isLive !== sub.liveState) {
        await prisma.socialSubscription.update({
          where: { id: sub.id },
          data: { liveState: isLive },
        });
      }
    }

    return { checked: plan.batch.length, announced };
  }

  async pollYouTube(client: Client): Promise<{ checked: number; announced: number }> {
    const guildIds = await enabledGuildIds(this.botId, 'feeds');
    const subs = await prisma.socialSubscription.findMany({
      where: { botId: this.botId, guildId: { in: guildIds }, platform: 'youtube', enabled: true },
      orderBy: { createdAt: 'asc' },
    });

    if (subs.length === 0) {
      return { checked: 0, announced: 0 };
    }

    const secrets = await this.readSecret<{ apiKey?: string }>('youtube');
    if (!secrets?.apiKey) {
      return { checked: 0, announced: 0 };
    }

    let announced = 0;
    let checked = 0;

    for (const sub of subs) {
      if (!consumeBudget(this.youtubeBudget)) {
        break;
      }

      checked += 1;

      const query = buildYouTubeQuery({ channelId: sub.account, apiKey: secrets.apiKey });
      const response = await this.fetchImpl(`${this.youtubeSearchUrl}?${query}`, {
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);

      if (!response?.ok) {
        continue;
      }

      const video = parseYouTubeSearch(await response.json());
      if (!video || video.videoId === sub.lastVideo) {
        continue;
      }

      const guild = await prisma.guild.findUnique({
        where: { id: sub.guildId },
        select: { discordId: true },
      });
      if (!guild) {
        continue;
      }

      const feedRole = await this.feeds.roleForChannel(guild.discordId, sub.channelId);
      const content = applySocialTemplate(sub.template ?? 'Nuevo vídeo de {channel}: {title}', {
        title: video.title,
        channel: video.channelTitle || sub.account,
        url: video.url,
      });

      const published = await this.feeds.publishWithRole(
        client,
        guild.discordId,
        sub.channelId,
        feedRole?.roleId ?? null,
        content,
      );

      if (published) {
        announced += 1;
        await prisma.socialSubscription.update({
          where: { id: sub.id },
          data: { lastVideo: video.videoId },
        });
      }
    }

    return { checked, announced };
  }

  quotaStatus(): { twitch: number; youtube: number } {
    return {
      twitch: Math.max(0, this.twitchBudget.limit - this.twitchBudget.used),
      youtube: Math.max(0, this.youtubeBudget.limit - this.youtubeBudget.used),
    };
  }
}

export function logSocialError(message: string, context: Record<string, unknown>): void {
  logger.warn(message, context);
}
