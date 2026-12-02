import { createHash } from 'node:crypto';
import { prisma } from '@betterbot/db/client';
import { enabledGuildIds } from '@betterbot/db/modules';
import { chunk } from '@betterbot/core';
import { logger } from '../logger';
import { FeedService } from '../feeds/service';

export interface FeedItem {
  id: string;
  title: string;
  link: string;
  published?: string;
}

/**
 * Extrae los elementos de un feed RSS o Atom sin dependencias externas. Devuelve
 * los títulos y enlaces encontrados en orden de aparición.
 */
export function parseRss(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];

  for (const block of blocks.slice(0, 20)) {
    const title = extractTag(block, 'title');
    const link = extractLink(block);
    const guid = extractTag(block, 'guid') ?? extractTag(block, 'id') ?? link;
    const published =
      extractTag(block, 'pubDate') ??
      extractTag(block, 'updated') ??
      extractTag(block, 'published');

    if (!title || !link) {
      continue;
    }

    items.push({
      id: guid ?? hash(link),
      title: decodeEntities(title),
      link: link.trim(),
      published: published ?? undefined,
    });
  }

  return items;
}

function extractTag(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  return match?.[1]?.trim() ?? null;
}

function extractLink(block: string): string | null {
  const href = /<link[^>]*href="([^"]+)"/i.exec(block);
  if (href?.[1]) {
    return href[1];
  }
  return extractTag(block, 'link');
}

function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
}

function hash(value: string): string {
  return createHash('sha1').update(value).digest('hex');
}

export function applyTemplate(template: string, item: FeedItem, source: string): string {
  return template
    .replace(/\{title\}/gi, item.title)
    .replace(/\{link\}/gi, item.link)
    .replace(/\{url\}/gi, item.link)
    .replace(/\{source\}/gi, source)
    .replace(/\{date\}/gi, item.published ?? '')
    .slice(0, 1900);
}

export interface AutofeedRunResult {
  checked: number;
  published: number;
  skipped: number;
  errors: number;
}

/**
 * Consulta las fuentes configuradas y publica los elementos nuevos. La memoria
 * de lo ya publicado se guarda en `lastItemId` para no repetir anuncios.
 */
export class AutofeedPoller {
  private readonly botId: string;
  private readonly feeds: FeedService;

  constructor(botId: string, feeds: FeedService) {
    this.botId = botId;
    this.feeds = feeds;
  }

  async run(client: import('discord.js').Client, limit = 10): Promise<AutofeedRunResult> {
    const result: AutofeedRunResult = { checked: 0, published: 0, skipped: 0, errors: 0 };

    const guildIds = await enabledGuildIds(this.botId, 'feeds');
    if (guildIds.length === 0) {
      return result;
    }

    const sources = await prisma.autofeed.findMany({
      where: {
        botId: this.botId,
        guildId: { in: guildIds },
        enabled: true,
        type: { in: ['rss', 'reddit'] },
      },
      take: limit,
    });

    for (const source of sources) {
      result.checked += 1;

      const url = source.type === 'reddit' ? redditFeedUrl(source.source) : source.source;
      if (!url) {
        result.errors += 1;
        continue;
      }

      let xml: string;
      try {
        const response = await fetch(url, {
          headers: { 'user-agent': 'BetterBot/1.0 (+https://github.com/Jozeeh/BetterBot)' },
          signal: AbortSignal.timeout(10_000),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        xml = await response.text();
      } catch (error) {
        logger.warn('No se pudo leer la fuente', {
          botId: this.botId,
          source: source.source,
          error: error instanceof Error ? error.message : String(error),
        });
        result.errors += 1;
        continue;
      }

      const items = parseRss(xml);
      if (items.length === 0) {
        result.skipped += 1;
        continue;
      }

      const newest = items[0];
      if (!newest) {
        result.skipped += 1;
        continue;
      }

      if (source.lastItemId === newest.id) {
        result.skipped += 1;
        continue;
      }

      const guild = await prisma.guild.findUnique({
        where: { id: source.guildId },
        select: { discordId: true },
      });

      if (!guild) {
        result.errors += 1;
        continue;
      }

      const feedRole = await this.feeds.roleForChannel(guild.discordId, source.channelId);
      const template = source.template ?? '**{title}**\n{link}';
      const content = applyTemplate(template, newest, source.source);

      const published = await this.feeds.publishWithRole(
        client,
        guild.discordId,
        source.channelId,
        feedRole?.roleId ?? null,
        content,
      );

      if (published) {
        result.published += 1;
        await prisma.autofeed.update({
          where: { id: source.id },
          data: { lastItemId: newest.id },
        });
      } else {
        result.errors += 1;
      }
    }

    return result;
  }

  /** Reparte las fuentes en lotes para respetar el límite de llamadas. */
  static planSources(sources: string[], maxPerCall: number): string[][] {
    return chunk(sources, maxPerCall);
  }
}

export function redditFeedUrl(input: string): string | null {
  const trimmed = input.trim().replace(/^\/?r\//i, '');
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.endsWith('.rss') ? trimmed : `${trimmed.replace(/\/$/, '')}/.rss`;
  }
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return null;
  }
  return `https://www.reddit.com/r/${trimmed}/.rss`;
}
