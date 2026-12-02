import type { Client, Message } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { loadLevelConfig, levelFromXp, randomXp } from './commands';

const COOLDOWN_MS = 60_000;
/** Número de entradas a partir del cual se purgan los enfriamientos vencidos. */
const COOLDOWN_PRUNE_SIZE = 5_000;

/**
 * Otorga experiencia por mensaje respetando el enfriamiento por miembro y
 * anunciando los cambios de nivel en el canal configurado.
 */
export class LevelEvents {
  private readonly botId: string;
  private readonly cooldowns = new Map<string, number>();

  constructor(botId: string) {
    this.botId = botId;
  }

  register(client: Client): void {
    client.on('messageCreate', (message) => {
      void this.onMessage(message).catch(() => undefined);
    });
  }

  /** Elimina los enfriamientos que ya han vencido. */
  pruneCooldowns(now: number): void {
    for (const [key, last] of this.cooldowns) {
      if (now - last >= COOLDOWN_MS) {
        this.cooldowns.delete(key);
      }
    }
  }

  get cooldownCount(): number {
    return this.cooldowns.size;
  }

  private async onMessage(message: Message): Promise<void> {
    if (!message.guildId || message.author.bot || message.content.length < 3) {
      return;
    }
    if (!(await isModuleEnabled(this.botId, message.guildId, 'levels'))) {
      return;
    }

    const guild = await prisma.guild.findFirst({
      where: { botId: this.botId, discordId: message.guildId },
      select: { id: true },
    });
    if (!guild) {
      return;
    }

    const config = await loadLevelConfig(this.botId, guild.id);
    if (!config.enabled) {
      return;
    }

    const key = `${guild.id}:${message.author.id}`;
    const now = Date.now();
    const last = this.cooldowns.get(key) ?? 0;
    if (now - last < COOLDOWN_MS) {
      return;
    }
    this.cooldowns.set(key, now);
    if (this.cooldowns.size > COOLDOWN_PRUNE_SIZE) {
      this.pruneCooldowns(now);
    }

    const amount = randomXp();
    const before = await prisma.levelUser.findUnique({
      where: {
        botId_guildId_userId: { botId: this.botId, guildId: guild.id, userId: message.author.id },
      },
    });

    const after = await prisma.levelUser.upsert({
      where: {
        botId_guildId_userId: { botId: this.botId, guildId: guild.id, userId: message.author.id },
      },
      update: {
        xp: { increment: BigInt(amount) },
        messages: { increment: 1 },
        lastXpAt: new Date(),
      },
      create: {
        botId: this.botId,
        guildId: guild.id,
        userId: message.author.id,
        xp: BigInt(amount),
        messages: 1,
        lastXpAt: new Date(),
      },
    });

    const beforeProgress = levelFromXp(Number(before?.xp ?? 0n));
    const afterProgress = levelFromXp(Number(after.xp));

    if (afterProgress.level <= beforeProgress.level) {
      return;
    }

    const rewards = await prisma.levelReward.findMany({
      where: { botId: this.botId, guildId: guild.id },
      orderBy: { level: 'asc' },
    });

    const member = await message.guild?.members.fetch(message.author.id).catch(() => null);
    if (!member) {
      return;
    }

    for (const reward of rewards) {
      if (reward.level <= afterProgress.level && !member.roles.cache.has(reward.roleId)) {
        await member.roles.add(reward.roleId, 'Recompensa de nivel').catch(() => undefined);
      }
    }

    const channelId = config.channelId;
    const channel = channelId
      ? await message.guild?.channels.fetch(channelId).catch(() => null)
      : null;

    if (channel?.isTextBased() && 'send' in channel) {
      await channel
        .send(`🎉 <@${message.author.id}> alcanzó el nivel **${afterProgress.level}**.`)
        .catch(() => undefined);
    }
  }
}
