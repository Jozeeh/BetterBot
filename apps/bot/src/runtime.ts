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
import { PrefixTagEvents } from './content/prefix-tags';
import { ComponentEvents } from './community/components';
import { StarboardEvents } from './starboard/events';
import { HighlightEvents } from './utilities/highlights';
import { VoiceLinkEvents } from './utilities/voicelink';
import { BirthdayEvents } from './utilities/birthdays';
import { GreetingEvents } from './welcome/events';
import { FeedService } from './feeds/service';
import { AutofeedPoller } from './feeds/autofeed';
import { SocialPoller } from './feeds/social';
import { BotJobConsumer } from './queue/consumer';
import { ensureModuleEnabled, moduleForComponent } from './modules';

export interface BotRecord {
  id: string;
  name: string;
  discordAppId: string;
  tokenEnc: string;
  avatarUrl?: string | null;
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
  private readonly birthdays: BirthdayEvents;
  private readonly jobs: BotJobConsumer;
  private feedTimer?: NodeJS.Timeout;
  private feedWarmupTimer?: NodeJS.Timeout;
  private heartbeatTimer?: NodeJS.Timeout;

  constructor(bot: BotRecord, appKey: string) {
    this.bot = bot;
    this.appKey = appKey;
    this.automod = new AutomodDetector(bot.id);
    this.scheduled = new ScheduledEvents(bot.id);
    this.birthdays = new BirthdayEvents(bot.id);
    this.jobs = new BotJobConsumer(bot.id);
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
    new PrefixTagEvents(bot.id).register(this.client);
    new StarboardEvents(bot.id).register(this.client);
    new HighlightEvents(bot.id).register(this.client);
    new VoiceLinkEvents(bot.id).register(this.client);
    new GreetingEvents(bot.id).register(this.client);

    const components = new ComponentEvents(bot.id);
    this.client.on('interactionCreate', (interaction) => {
      if (interaction.isButton()) {
        void ensureModuleEnabled(bot.id, interaction, moduleForComponent(interaction.customId))
          .then((enabled) => (enabled ? components.handle(interaction) : false))
          .catch(async (error: unknown) => {
            logger.error('Error al procesar un botón', {
              botId: this.bot.id,
              customId: interaction.customId,
              error: error instanceof Error ? error.message : String(error),
            });
            const notice = {
              content: 'No se pudo procesar la acción. Inténtalo de nuevo.',
              ephemeral: true,
            };
            await (
              interaction.replied || interaction.deferred
                ? interaction.followUp(notice)
                : interaction.reply(notice)
            ).catch(() => undefined);
          });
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
    if (this.feedTimer) {
      clearInterval(this.feedTimer);
      this.feedTimer = undefined;
    }
    if (this.feedWarmupTimer) {
      clearTimeout(this.feedWarmupTimer);
      this.feedWarmupTimer = undefined;
    }
    this.scheduled.stop();
    this.birthdays.stop();
    this.jobs.stop();
    if (!this.client.isReady() && this.client.readyTimestamp === null) {
      return;
    }
    await this.client.destroy();
  }

  private async onReady(): Promise<void> {
    const avatarUrl =
      this.bot.avatarUrl || !this.client.user
        ? null
        : this.client.user.displayAvatarURL({ extension: 'png', size: 128 });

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
        ...(avatarUrl ? { avatarUrl } : {}),
      },
    });

    if (avatarUrl) {
      this.bot.avatarUrl = avatarUrl;
      await prisma.botIdentity.updateMany({
        where: { botId: this.bot.id, avatarUrl: null },
        data: { avatarUrl },
      });
    }

    await this.syncGuilds();
    await this.registerCommands();
    this.scheduled.start(this.client);
    this.birthdays.start(this.client);
    this.jobs.start(this.client);
    this.startFeedPolling();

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

      const notice = { content: 'Ocurrió un error al ejecutar el comando.', ephemeral: true };
      // Si la interacción ya caducó, responder también falla: se ignora para no
      // dejar una promesa rechazada sin capturar.
      await (
        interaction.replied || interaction.deferred
          ? interaction.followUp(notice)
          : interaction.reply(notice)
      ).catch(() => undefined);
    }
  }

  /**
   * Arranca el sondeo de fuentes automáticas y redes sociales. La primera ronda
   * se retrasa un minuto para no competir con la sincronización inicial.
   */
  private startFeedPolling(): void {
    const feeds = new FeedService(this.bot.id);

    const run = async () => {
      const autofeeds = new AutofeedPoller(this.bot.id, feeds);
      const social = new SocialPoller(this.bot.id, feeds);

      const results = await Promise.allSettled([
        autofeeds.run(this.client, 10),
        social.pollTwitch(this.client),
        social.pollYouTube(this.client),
      ]);

      for (const result of results) {
        if (result.status === 'rejected') {
          logger.warn('Error en el sondeo de fuentes', {
            botId: this.bot.id,
            error: result.reason instanceof Error ? result.reason.message : String(result.reason),
          });
        }
      }
    };

    this.feedTimer = setInterval(
      () => {
        void run().catch(() => undefined);
      },
      5 * 60 * 1000,
    );

    this.feedWarmupTimer = setTimeout(() => {
      this.feedWarmupTimer = undefined;
      void run().catch(() => undefined);
    }, 60 * 1000);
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
