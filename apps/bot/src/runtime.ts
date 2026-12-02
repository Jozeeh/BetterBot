import { Client, GatewayIntentBits, Partials, type Guild, type Interaction } from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { decryptSecret } from '@betterbot/core';
import { logger } from './logger';
import { runCommand, registeredCommands } from './commands';
import { AutomodDetector } from './automod/detector';
import { RoleEvents } from './roles/events';
import { LogEvents } from './logging/events';
import { LevelEvents } from './levels/events';
import { ScheduledEvents } from './utilities/scheduled';
import { TriggerEvents } from './content/triggers';
import { ComponentEvents } from './community/components';

export interface BotRecord {
  id: string;
  name: string;
  discordAppId: string;
  tokenEnc: string;
}

const INTENTS = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
  GatewayIntentBits.GuildMessageReactions,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildEmojisAndStickers,
  GatewayIntentBits.GuildInvites,
  GatewayIntentBits.DirectMessages,
];

/**
 * Una instancia de este tipo gestiona la conexión de un único bot con Discord.
 * Cada bot tiene su propio cliente, su propio token y su propio conjunto de
 * servidores, de modo que su estado nunca se comparte con otro bot.
 */
export class BotRuntime {
  readonly bot: BotRecord;
  private readonly client: Client;
  private readonly appKey: string;
  private readonly automod: AutomodDetector;
  private readonly scheduled: ScheduledEvents;
  private heartbeatTimer?: NodeJS.Timeout;

  constructor(bot: BotRecord, appKey: string) {
    this.bot = bot;
    this.appKey = appKey;
    this.automod = new AutomodDetector(bot.id);
    this.scheduled = new ScheduledEvents(bot.id);
    this.client = new Client({
      intents: INTENTS,
      partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.GuildMember],
    });

    this.client.on('interactionCreate', (interaction) => {
      void this.onInteraction(interaction);
    });
    this.client.on('messageCreate', (message) => {
      void this.automod.handle(message, this.client).catch((error) => {
        logger.error('Error en el automod', {
          botId: this.bot.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    });
    this.client.on('guildCreate', (guild) => {
      void this.onGuildCreate(guild);
    });
    this.client.on('guildDelete', (guild) => {
      void this.onGuildDelete(guild);
    });
    this.client.on('error', (error) => {
      logger.error('Error del cliente de Discord', {
        botId: this.bot.id,
        error: error.message,
      });
    });

    new RoleEvents(bot.id).register(this.client);
    new LogEvents(bot.id).register(this.client);
    new LevelEvents(bot.id).register(this.client);
    new TriggerEvents(bot.id).register(this.client);

    const components = new ComponentEvents(bot.id);
    this.client.on('interactionCreate', (interaction) => {
      if (interaction.isButton()) {
        void components.handle(interaction).catch(() => undefined);
      }
    });
  }

  get id(): string {
    return this.bot.id;
  }

  get isReady(): boolean {
    return this.client.isReady();
  }

  get guildCount(): number {
    return this.client.guilds.cache.size;
  }

  async start(): Promise<void> {
    const token = decryptSecret(this.bot.tokenEnc, this.appKey);

    this.client.once('clientReady', () => {
      void this.onReady();
    });

    await this.client.login(token);
  }

  async stop(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
    }
    this.scheduled.stop();
    if (!this.client.isReady() && this.client.readyTimestamp === null) {
      return;
    }
    await this.client.destroy();
  }

  private async onReady(): Promise<void> {
    logger.info('Bot conectado', {
      botId: this.bot.id,
      tag: this.client.user?.tag,
      guilds: this.client.guilds.cache.size,
    });

    await prisma.bot.update({
      where: { id: this.bot.id },
      data: {
        status: 'online',
        statusMessage: null,
        lastStartedAt: new Date(),
        lastHeartbeatAt: new Date(),
        shardCount: this.client.options.shardCount ?? 1,
      },
    });

    await this.syncGuilds();
    await this.registerCommands();
    this.scheduled.start(this.client);

    this.heartbeatTimer = setInterval(() => {
      void this.sendHeartbeat();
    }, 30_000);
  }

  private async syncGuilds(): Promise<void> {
    const guilds = [...this.client.guilds.cache.values()];

    for (const guild of guilds) {
      await prisma.guild.upsert({
        where: { botId_discordId: { botId: this.bot.id, discordId: guild.id } },
        update: {
          name: guild.name,
          iconUrl: guild.iconURL(),
          ownerDiscordId: guild.ownerId,
          memberCount: guild.memberCount,
          active: true,
          leftAt: null,
        },
        create: {
          botId: this.bot.id,
          discordId: guild.id,
          name: guild.name,
          iconUrl: guild.iconURL(),
          ownerDiscordId: guild.ownerId,
          memberCount: guild.memberCount,
        },
      });
    }

    const presentIds = guilds.map((guild) => guild.id);
    await prisma.guild.updateMany({
      where: { botId: this.bot.id, discordId: { notIn: presentIds }, active: true },
      data: { active: false, leftAt: new Date() },
    });
  }

  private async onGuildCreate(guild: Guild): Promise<void> {
    await prisma.guild.upsert({
      where: { botId_discordId: { botId: this.bot.id, discordId: guild.id } },
      update: {
        name: guild.name,
        iconUrl: guild.iconURL(),
        ownerDiscordId: guild.ownerId,
        memberCount: guild.memberCount,
        active: true,
        leftAt: null,
      },
      create: {
        botId: this.bot.id,
        discordId: guild.id,
        name: guild.name,
        iconUrl: guild.iconURL(),
        ownerDiscordId: guild.ownerId,
        memberCount: guild.memberCount,
      },
    });

    logger.info('Bot añadido a un servidor', { botId: this.bot.id, guildId: guild.id });
  }

  private async onGuildDelete(guild: Guild): Promise<void> {
    await prisma.guild.updateMany({
      where: { botId: this.bot.id, discordId: guild.id },
      data: { active: false, leftAt: new Date() },
    });

    logger.info('Bot eliminado de un servidor', { botId: this.bot.id, guildId: guild.id });
  }

  private async registerCommands(): Promise<void> {
    if (!this.client.application) {
      return;
    }
    await this.client.application.commands.set(registeredCommands());
    logger.info('Comandos registrados', {
      botId: this.bot.id,
      count: registeredCommands().length,
    });
  }

  private async onInteraction(interaction: Interaction): Promise<void> {
    if (!interaction.isChatInputCommand()) {
      return;
    }
    if (!interaction.guildId) {
      await interaction.reply({
        content: 'Este comando solo funciona dentro de un servidor.',
        ephemeral: true,
      });
      return;
    }

    try {
      await runCommand(this.bot.id, interaction);
    } catch (error) {
      logger.error('Error al ejecutar un comando', {
        botId: this.bot.id,
        command: interaction.commandName,
        error: error instanceof Error ? error.message : String(error),
      });

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({
          content: 'Ocurrió un error al ejecutar el comando.',
          ephemeral: true,
        });
      } else {
        await interaction.reply({
          content: 'Ocurrió un error al ejecutar el comando.',
          ephemeral: true,
        });
      }
    }
  }

  private async sendHeartbeat(): Promise<void> {
    try {
      await prisma.bot.update({
        where: { id: this.bot.id },
        data: { lastHeartbeatAt: new Date(), status: 'online' },
      });
    } catch (error) {
      logger.warn('No se pudo registrar el latido del bot', {
        botId: this.bot.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
