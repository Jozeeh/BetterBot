import { PermissionFlagsBits, type Client, type Message } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { createContext, runTag } from '@betterbot/tagscript';
import { logger } from '../logger';
import { resolveTag } from './commands';
import { readPrefixes } from './prefix';
import { tagDeniedReason } from './tag-policy';

const CACHE_TTL_MS = 30_000;

export interface PrefixInvocation {
  prefix: string;
  name: string;
  args: string;
}

/**
 * Interpreta un mensaje como invocación de tag. Si varios prefijos coinciden se
 * usa el más largo, de modo que `!!` no se confunde con `!`.
 */
export function parsePrefixInvocation(
  content: string,
  prefixes: string[],
): PrefixInvocation | null {
  const prefix = [...prefixes]
    .filter((value) => value.length > 0 && content.startsWith(value))
    .sort((a, b) => b.length - a.length)[0];
  if (!prefix) {
    return null;
  }

  const rest = content.slice(prefix.length);
  const match = /^(\S+)\s*([\s\S]*)$/.exec(rest);
  if (!match?.[1]) {
    return null;
  }

  return { prefix, name: match[1].toLowerCase(), args: (match[2] ?? '').trim() };
}

/**
 * Ejecuta tags escritos con alguno de los prefijos del servidor, por ejemplo
 * `!reglas`. Los prefijos se cachean por servidor durante unos segundos.
 */
export class PrefixTagEvents {
  private readonly botId: string;
  private readonly cache = new Map<
    string,
    { guildRecordId: string | null; prefixes: string[]; loadedAt: number }
  >();

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on('messageCreate', (message) => {
      void this.onMessage(message).catch((error) => {
        logger.error('Error al ejecutar un tag por prefijo', {
          botId: this.botId,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    });
  }

  private async load(guildDiscordId: string) {
    const cached = this.cache.get(guildDiscordId);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
      return cached;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildDiscordId },
      select: { id: true },
    });
    const entry = {
      guildRecordId: guild?.id ?? null,
      prefixes: guild ? await readPrefixes(guild.id) : [],
      loadedAt: Date.now(),
    };
    this.cache.set(guildDiscordId, entry);
    return entry;
  }

  private async onMessage(message: Message): Promise<void> {
    if (!message.guild || !message.guildId || message.author.bot || !message.content) {
      return;
    }

    const { guildRecordId, prefixes } = await this.load(message.guildId);
    if (!guildRecordId || prefixes.length === 0) {
      return;
    }

    const invocation = parsePrefixInvocation(message.content, prefixes);
    if (!invocation) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, message.guildId, 'tags'))) {
      return;
    }

    const resolved = await resolveTag(guildRecordId, invocation.name);
    if (!resolved) {
      return;
    }

    const channel = message.channel;
    const canManage =
      message.member?.permissionsIn(message.channelId).has(PermissionFlagsBits.ManageMessages) ??
      false;
    const denied = tagDeniedReason(resolved.tag, {
      canManage,
      nsfwChannel: 'nsfw' in channel && Boolean(channel.nsfw),
    });
    if (denied) {
      await message.reply({ content: denied, allowedMentions: { parse: [] } }).catch(() => null);
      return;
    }

    await prisma.tag.update({
      where: { id: resolved.tag.id },
      data: { uses: { increment: 1 } },
    });

    const result = runTag(
      resolved.tag.content,
      createContext({
        args: invocation.args,
        message: message.content,
        uses: resolved.tag.uses + 1,
        userId: message.author.id,
        userName: message.author.username,
        channelId: message.channelId,
        channelName: 'name' in channel && typeof channel.name === 'string' ? channel.name : '',
        serverId: message.guildId,
        serverName: message.guild.name,
        memberCount: message.guild.memberCount,
      }),
    );

    if (result.sideEffects.some((effect) => effect.type === 'delete')) {
      await message.delete().catch(() => undefined);
    }

    const output = result.output.slice(0, 2000);
    if (!output.trim()) {
      return;
    }

    const reply =
      'send' in channel
        ? await channel
            .send({ content: output, allowedMentions: { parse: ['users'] } })
            .catch(() => null)
        : null;

    if (reply) {
      for (const effect of result.sideEffects) {
        if (effect.type === 'react') {
          await reply.react(effect.emoji).catch(() => undefined);
        }
      }
    }
  }
}
