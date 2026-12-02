import { prisma } from '@betterbot/db/client';
import type { Client } from 'discord.js';
import { createBudget, consumeBudget, planPolling } from '@betterbot/core';
import { logger } from '../logger';
import { FeedService } from './service';

export interface LiveStream {
  login: string;
  displayName: string;
  game: string;
  title: string;
  url: string;
}

const TWITCH_TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const TWITCH_STREAMS_URL = 'https://api.twitch.tv/helix/streams';
const YOUTUBE_SEARCH_URL = 'https://www.googleapis.com/youtube/v3/search';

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
  private readonly twitchBudget = createBudget(60, 60_000);
  private readonly youtubeBudget = createBudget(100, 24 * 60 * 60 * 1000);
  private twitchToken: { value: string; expiresAt: number } | null = null;

  constructor(botId: string, feeds: FeedService) {
    this.botId = botId;
    this.feeds = feeds;
  }

  private async getTwitchToken(): Promise<string | null> {
    if (this.twitchToken && this.twitchToken.expiresAt > Date.now()) {
      return this.twitchToken.value;
    }

    const credential = await prisma.integrationCredential.findFirst({
      where: { service: 'twitch', botId: null },
    });

    if (!credential) {
      return null;
    }

    const appKey = process.env.APP_KEY;
    if (!appKey) {
      return null;
    }

    const { decryptSecret } = await import('@betterbot/core');
    let parsed: { clientId?: string; clientSecret?: string };
    try {
      parsed = JSON.parse(decryptSecret(credential.secretEnc, appKey)) as {
        clientId?: string;
        clientSecret?: string;
      };
    } catch {
      return null;
    }

    if (!parsed.clientId || !parsed.clientSecret) {
      return null;
    }

    const params = new URLSearchParams({
      client_id: parsed.clientId,
      client_secret: parsed.clientSecret,
      grant_type: 'client_credentials',
    });

    const response = await fetch(`${TWITCH_TOKEN_URL}?${params.toString()}`, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);

    if (!response?.ok) {
      return null;
    }

    const data = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      return null;
    }

    this.twitchToken = {
      value: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 - 60_000,
    };

    return this.twitchToken.value;
  }

  async pollTwitch(client: Client): Promise<{ checked: number; announced: number }> {
    const subs = await prisma.socialSubscription.findMany({
      where: { botId: this.botId, platform: 'twitch', enabled: true },
    });

    if (subs.length === 0) {
      return { checked: 0, announced: 0 };
    }

    const check = planPolling(
      subs.map((sub) => sub.account),
      100,
      this.twitchBudget.limit - this.twitchBudget.used,
    );

    if (check.batch.length === 0) {
      return { checked: 0, announced: 0 };
    }

    const token = await this.getTwitchToken();
    if (!token) {
      return { checked: 0, announced: 0 };
    }

    const credential = await prisma.integrationCredential.findFirst({
      where: { service: 'twitch', botId: null },
    });
    const appKey = process.env.APP_KEY;
    if (!credential || !appKey) {
      return { checked: 0, announced: 0 };
    }

    const { decryptSecret } = await import('@betterbot/core');
    const secrets = JSON.parse(decryptSecret(credential.secretEnc, appKey)) as {
      clientId?: string;
    };
    if (!secrets.clientId) {
      return { checked: 0, announced: 0 };
    }

    if (!consumeBudget(this.twitchBudget)) {
      return { checked: 0, announced: 0 };
    }

    const params = new URLSearchParams();
    for (const login of check.batch.slice(0, 100)) {
      params.append('user_login', login);
    }

    const response = await fetch(`${TWITCH_STREAMS_URL}?${params.toString()}`, {
      headers: {
        'client-id': secrets.clientId,
        authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);

    if (!response?.ok) {
      return { checked: check.batch.length, announced: 0 };
    }

    const data = (await response.json()) as {
      data?: Array<{
        user_login: string;
        user_name: string;
        game_name: string;
        title: string;
      }>;
    };

    const live = new Map<string, LiveStream>();
    for (const entry of data.data ?? []) {
      live.set(entry.user_login.toLowerCase(), {
        login: entry.user_login,
        displayName: entry.user_name,
        game: entry.game_name,
        title: entry.title,
        url: `https://twitch.tv/${entry.user_login}`,
      });
    }

    let announced = 0;
    for (const sub of subs) {
      const stream = live.get(sub.account.toLowerCase());
      const isLive = Boolean(stream);

      if (isLive && !sub.liveState && stream) {
        const guild = await prisma.guild.findUnique({
          where: { id: sub.guildId },
          select: { discordId: true },
        });

        if (guild) {
          const feedRole = await this.feeds.roleForChannel(guild.discordId, sub.channelId);
          const template = sub.template ?? '{name} está en directo jugando a {game}';
          const content = applySocialTemplate(template, {
            name: stream.displayName,
            game: stream.game,
            title: stream.title,
            url: stream.url,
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

    return { checked: check.batch.length, announced };
  }

  async pollYouTube(client: Client): Promise<{ checked: number; announced: number }> {
    const subs = await prisma.socialSubscription.findMany({
      where: { botId: this.botId, platform: 'youtube', enabled: true },
    });

    if (subs.length === 0) {
      return { checked: 0, announced: 0 };
    }

    const credential = await prisma.integrationCredential.findFirst({
      where: { service: 'youtube', botId: null },
    });
    const appKey = process.env.APP_KEY;
    if (!credential || !appKey) {
      return { checked: 0, announced: 0 };
    }

    const { decryptSecret } = await import('@betterbot/core');
    const secrets = JSON.parse(decryptSecret(credential.secretEnc, appKey)) as {
      apiKey?: string;
    };
    if (!secrets.apiKey) {
      return { checked: 0, announced: 0 };
    }

    let announced = 0;
    let checked = 0;

    for (const sub of subs) {
      if (!consumeBudget(this.youtubeBudget)) {
        break;
      }

      checked += 1;

      const params = new URLSearchParams({
        part: 'snippet',
        channelId: sub.account,
        order: 'date',
        maxResults: '1',
        type: 'video',
        key: secrets.apiKey,
      });

      const response = await fetch(`${YOUTUBE_SEARCH_URL}?${params.toString()}`, {
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);

      if (!response?.ok) {
        continue;
      }

      const data = (await response.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: { title?: string; channelTitle?: string };
        }>;
      };

      const item = data.items?.[0];
      const videoId = item?.id?.videoId;
      if (!videoId || videoId === sub.lastVideo) {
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
      const template = sub.template ?? 'Nuevo vídeo de {channel}: {title}';
      const content = applySocialTemplate(template, {
        title: item.snippet?.title ?? 'Nuevo vídeo',
        channel: item.snippet?.channelTitle ?? sub.account,
        url: `https://youtube.com/watch?v=${videoId}`,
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
          data: { lastVideo: videoId },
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
