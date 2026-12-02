import { Events, type Client, type VoiceState } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { logger } from '../logger';

interface CachedLink {
  channelId: string;
  roleId: string;
}

const CACHE_TTL_MS = 60_000;

/**
 * Asigna un rol al entrar en un canal de voz y lo retira al salir. Cada enlace
 * es independiente y se cachea por servidor un minuto.
 */
export class VoiceLinkEvents {
  private readonly botId: string;
  private readonly cache = new Map<string, { links: CachedLink[]; loadedAt: number }>();

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on(Events.VoiceStateUpdate, (oldState, newState) => {
      void this.onVoiceState(oldState, newState).catch((error) => {
        logger.error('Error en enlace de voz', {
          botId: this.botId,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    });
  }

  private async load(guildRecordId: string): Promise<CachedLink[]> {
    const cached = this.cache.get(guildRecordId);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
      return cached.links;
    }

    const links = await prisma.voiceLink.findMany({
      where: { botId: this.botId, guildId: guildRecordId },
      select: { channelId: true, roleId: true },
    });

    this.cache.set(guildRecordId, { links, loadedAt: Date.now() });
    return links;
  }

  private async onVoiceState(oldState: VoiceState, newState: VoiceState): Promise<void> {
    const guildId = newState.guild?.id ?? oldState.guild?.id;
    if (!guildId) {
      return;
    }

    if (oldState.channelId === newState.channelId) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, guildId, 'voicelink'))) {
      return;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: guildId },
      select: { id: true },
    });
    if (!guild) {
      return;
    }

    const links = await this.load(guild.id);
    if (links.length === 0) {
      return;
    }

    const member = newState.member ?? oldState.member;
    if (!member || member.user.bot) {
      return;
    }

    const joined = links.find((link) => link.channelId === newState.channelId);
    if (joined && !member.roles.cache.has(joined.roleId)) {
      await member.roles.add(joined.roleId, 'Enlace de voz').catch(() => undefined);
    }

    const left = links.find((link) => link.channelId === oldState.channelId);
    if (left && member.roles.cache.has(left.roleId)) {
      // Si el miembro también está en otro canal enlazado, se conserva el rol.
      const stillLinked = links.some(
        (link) => link.roleId === left.roleId && link.channelId === newState.channelId,
      );
      if (!stillLinked) {
        await member.roles.remove(left.roleId, 'Enlace de voz').catch(() => undefined);
      }
    }
  }

  invalidate(guildRecordId?: string): void {
    if (guildRecordId) {
      this.cache.delete(guildRecordId);
      return;
    }
    this.cache.clear();
  }
}
