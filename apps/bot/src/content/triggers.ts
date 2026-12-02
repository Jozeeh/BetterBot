import type { Client, Message } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { parse, runTag, createContext } from '@betterbot/tagscript';

interface CachedTrigger {
  id: string;
  pattern: string;
  type: string;
  response: string;
  channelId: string | null;
}

/**
 * Evalúa los mensajes contra los triggers configurados y responde con el
 * resultado de TagScript. La configuración se cachea por servidor un minuto.
 */
export class TriggerEvents {
  private readonly botId: string;
  private readonly cache = new Map<string, { triggers: CachedTrigger[]; loadedAt: number }>();

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on('messageCreate', (message) => {
      void this.onMessage(message).catch(() => undefined);
    });
  }

  private async load(guildRecordId: string): Promise<CachedTrigger[]> {
    const cached = this.cache.get(guildRecordId);
    if (cached && Date.now() - cached.loadedAt < 60_000) {
      return cached.triggers;
    }

    const triggers = await prisma.trigger.findMany({
      where: { botId: this.botId, guildId: guildRecordId },
      select: { id: true, pattern: true, type: true, response: true, channelId: true },
    });

    this.cache.set(guildRecordId, { triggers, loadedAt: Date.now() });
    return triggers;
  }

  private matches(trigger: CachedTrigger, content: string): boolean {
    const text = content.toLowerCase();
    const pattern = trigger.pattern.toLowerCase();

    switch (trigger.type) {
      case 'exact':
        return text === pattern;
      case 'startswith':
        return text.startsWith(pattern);
      case 'endswith':
        return text.endsWith(pattern);
      case 'regex':
        try {
          return new RegExp(trigger.pattern, 'i').test(content);
        } catch {
          return false;
        }
      default:
        return text.includes(pattern);
    }
  }

  private async onMessage(message: Message): Promise<void> {
    if (!message.guildId || message.author.bot || !message.guild) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, message.guildId, 'tags'))) {
      return;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: message.guildId },
      select: { id: true },
    });
    if (!guild) {
      return;
    }

    const triggers = await this.load(guild.id);
    if (triggers.length === 0) {
      return;
    }

    const trigger = triggers.find(
      (entry) =>
        this.matches(entry, message.content) &&
        (entry.channelId === null || entry.channelId === message.channelId),
    );

    if (!trigger) {
      return;
    }

    const parsed = parse(trigger.response);
    if (parsed.issues.length > 0) {
      return;
    }

    const result = runTag(
      trigger.response,
      createContext({
        args: message.content,
        message: message.content,
        userId: message.author.id,
        userName: message.author.username,
        channelId: message.channelId,
        channelName: message.channel.isTextBased() ? 'canal' : '',
        serverId: message.guildId ?? '',
        serverName: message.guild.name,
        memberCount: message.guild.memberCount,
      }),
    );

    const shouldDelete = result.sideEffects.some((effect) => effect.type === 'delete');
    if (shouldDelete) {
      await message.delete().catch(() => undefined);
    }

    const reply = await message
      .reply({ content: result.output.slice(0, 2000) || '\u200b' })
      .catch(() => null);

    if (reply) {
      for (const effect of result.sideEffects) {
        if (effect.type === 'react') {
          await reply.react(effect.emoji).catch(() => undefined);
        }
      }
    }
  }
}
