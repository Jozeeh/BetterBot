import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type TextChannel,
} from 'discord.js';
import { commands, getCommand } from '@betterbot/discord';
import { parseDuration, formatDuration, MAX_TIMEOUT_SECONDS } from '@betterbot/core';
import { prisma } from '@betterbot/db/client';
import {
  banMember,
  kickMember,
  timeoutMember,
  removeTimeout,
  warnMember,
  type ModerationContext,
} from '../moderation/actions';
import {
  addUserNote,
  clearUserNotes,
  listUserNotes,
  massbanUsers,
  sendReport,
  setLockdown,
  softbanMember,
  tempbanMember,
} from '../moderation/extras';
import { clearWarnings, listWarnings } from '../moderation/cases';

export interface CommandContext {
  botId: string;
  interaction: ChatInputCommandInteraction;
}

type Handler = (context: CommandContext, interaction: ChatInputCommandInteraction) => Promise<void>;

function buildCommand(name: string): RESTPostAPIChatInputApplicationCommandsJSONBody {
  const definition = getCommand(name);
  if (!definition) {
    throw new Error(`Comando desconocido: ${name}`);
  }

  const builder = new SlashCommandBuilder()
    .setName(definition.name)
    .setDescription(definition.description);

  // Los comandos de moderación solo quedan visibles para quienes pueden moderar.
  if (definition.moderatorOnly || definition.requiresPermission) {
    builder.setDefaultMemberPermissions(0n);
  }

  switch (name) {
    case 'ban':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a banear').setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo del baneo'))
        .addIntegerOption((option) =>
          option
            .setName('dias')
            .setDescription('Días de mensajes a eliminar (0-7)')
            .setMinValue(0)
            .setMaxValue(7),
        )
        .addStringOption((option) =>
          option.setName('duracion').setDescription('Duración si es temporal, por ejemplo 7d'),
        );
      break;

    case 'kick':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a expulsar').setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'));
      break;

    case 'timeout':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a aislar').setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName('duracion')
            .setDescription('Duración, por ejemplo 10m o 2h')
            .setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'));
      break;

    case 'warn':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a advertir').setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'));
      break;

    case 'warns':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a consultar').setRequired(true),
        )
        .addBooleanOption((option) =>
          option.setName('limpiar').setDescription('Elimina todas sus advertencias'),
        );
      break;

    case 'purge':
      builder
        .addIntegerOption((option) =>
          option
            .setName('cantidad')
            .setDescription('Número de mensajes a eliminar (1-100)')
            .setMinValue(1)
            .setMaxValue(100)
            .setRequired(true),
        )
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Elimina solo los mensajes de este miembro'),
        );
      break;

    case 'untimeout':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a liberar').setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'));
      break;

    case 'softban':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a expulsar').setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'))
        .addIntegerOption((option) =>
          option
            .setName('dias')
            .setDescription('Días de mensajes a eliminar (0-7)')
            .setMinValue(0)
            .setMaxValue(7),
        );
      break;

    case 'tempban':
      builder
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro a banear').setRequired(true),
        )
        .addStringOption((option) =>
          option.setName('duracion').setDescription('Por ejemplo 1d o 7d').setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'))
        .addIntegerOption((option) =>
          option
            .setName('dias')
            .setDescription('Días de mensajes a eliminar (0-7)')
            .setMinValue(0)
            .setMaxValue(7),
        );
      break;

    case 'massban':
      builder
        .addStringOption((option) =>
          option
            .setName('identificadores')
            .setDescription('Identificadores separados por espacios o comas')
            .setRequired(true),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'))
        .addIntegerOption((option) =>
          option
            .setName('dias')
            .setDescription('Días de mensajes a eliminar (0-7)')
            .setMinValue(0)
            .setMaxValue(7),
        );
      break;

    case 'report':
      builder.addStringOption((option) =>
        option.setName('motivo').setDescription('Qué estás reportando').setRequired(true),
      );
      break;

    case 'lockdown':
      builder
        .addSubcommand((sub) =>
          sub
            .setName('servidor')
            .setDescription('Bloquea todos los canales de texto')
            .addStringOption((option) =>
              option.setName('duracion').setDescription('Duración, por ejemplo 30m'),
            )
            .addStringOption((option) => option.setName('motivo').setDescription('Motivo')),
        )
        .addSubcommand((sub) =>
          sub
            .setName('canal')
            .setDescription('Bloquea el canal actual')
            .addStringOption((option) =>
              option.setName('duracion').setDescription('Duración, por ejemplo 30m'),
            )
            .addStringOption((option) => option.setName('motivo').setDescription('Motivo')),
        );
      break;

    case 'unlock':
      builder
        .addStringOption((option) =>
          option
            .setName('alcance')
            .setDescription('Qué reabrir')
            .addChoices(
              { name: 'Canal actual', value: 'canal' },
              { name: 'Todo el servidor', value: 'servidor' },
            ),
        )
        .addStringOption((option) => option.setName('motivo').setDescription('Motivo'));
      break;

    case 'notes':
      builder
        .addSubcommand((sub) =>
          sub
            .setName('añadir')
            .setDescription('Añade una nota')
            .addUserOption((option) =>
              option.setName('miembro').setDescription('Miembro').setRequired(true),
            )
            .addStringOption((option) =>
              option.setName('texto').setDescription('Contenido de la nota').setRequired(true),
            ),
        )
        .addSubcommand((sub) =>
          sub
            .setName('ver')
            .setDescription('Muestra las notas')
            .addUserOption((option) =>
              option.setName('miembro').setDescription('Miembro').setRequired(true),
            ),
        )
        .addSubcommand((sub) =>
          sub
            .setName('limpiar')
            .setDescription('Elimina todas las notas')
            .addUserOption((option) =>
              option.setName('miembro').setDescription('Miembro').setRequired(true),
            ),
        );
      break;

    default:
      break;
  }

  return builder.toJSON();
}

async function resolveModerationContext(
  context: CommandContext,
): Promise<ModerationContext | null> {
  const { interaction, botId } = context;
  if (!interaction.guild || !interaction.guildId) {
    return null;
  }

  const guild = await prisma.guild.findFirst({
    where: { botId, discordId: interaction.guildId },
    select: { id: true },
  });

  if (!guild) {
    return null;
  }

  return {
    botId,
    guild: interaction.guild,
    guildRecordId: guild.id,
    moderator: interaction.user,
    moderatorTag: interaction.user.tag,
  };
}

async function resolveTarget(
  interaction: ChatInputCommandInteraction,
): Promise<GuildMember | null> {
  const user = interaction.options.getUser('miembro', true);
  if (!interaction.guild) {
    return null;
  }
  return interaction.guild.members.fetch(user.id).catch(() => null);
}

async function reply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  await interaction.reply({ content, ephemeral: true });
}

const handlers: Record<string, Handler> = {
  async ban(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    const duration = interaction.options.getString('duracion');
    let durationS: number | undefined;

    if (duration) {
      const parsed = parseDuration(duration);
      if (!parsed.valid) {
        await reply(interaction, `Duración no válida: ${parsed.error}`);
        return;
      }
      durationS = parsed.seconds;
    }

    const result = await banMember(moderation, member, {
      reason: interaction.options.getString('motivo') ?? undefined,
      deleteDays: interaction.options.getInteger('dias') ?? undefined,
      durationS,
    });
    await reply(interaction, result.message);
  },

  async kick(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    const result = await kickMember(moderation, member, {
      reason: interaction.options.getString('motivo') ?? undefined,
    });
    await reply(interaction, result.message);
  },

  async timeout(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    const parsed = parseDuration(interaction.options.getString('duracion', true));
    if (!parsed.valid) {
      await reply(interaction, `Duración no válida: ${parsed.error}`);
      return;
    }
    if (parsed.seconds > MAX_TIMEOUT_SECONDS) {
      await reply(interaction, `El máximo permitido es ${formatDuration(MAX_TIMEOUT_SECONDS)}.`);
      return;
    }

    const result = await timeoutMember(moderation, member, {
      reason: interaction.options.getString('motivo') ?? undefined,
      durationS: parsed.seconds,
    });
    await reply(interaction, result.message);
  },

  async warn(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    const result = await warnMember(moderation, member, {
      reason: interaction.options.getString('motivo') ?? undefined,
    });
    await reply(interaction, result.message);
  },

  async warns(context) {
    const { interaction, botId } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    if (interaction.options.getBoolean('limpiar')) {
      const removed = await clearWarnings(botId, moderation.guildRecordId, member.id);
      await reply(interaction, `Se eliminaron ${removed} advertencias.`);
      return;
    }

    const warnings = await listWarnings(botId, moderation.guildRecordId, member.id);

    if (warnings.length === 0) {
      await reply(interaction, 'Ese miembro no tiene advertencias.');
      return;
    }

    const description = warnings
      .map(
        (warning, index) =>
          `${index + 1}. ${warning.reason ?? 'Sin motivo'} — <t:${Math.floor(
            warning.createdAt.getTime() / 1000,
          )}:R>`,
      )
      .join('\n');

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle(`Advertencias de ${member.user.tag}`)
          .setDescription(description.slice(0, 4000))
          .setColor(0xfaa61a),
      ],
      ephemeral: true,
    });
  },

  async purge(context) {
    const { interaction } = context;
    if (!interaction.channel?.isTextBased() || !('bulkDelete' in interaction.channel)) {
      await reply(interaction, 'Este canal no admite purgas.');
      return;
    }

    const amount = interaction.options.getInteger('cantidad', true);
    const target = interaction.options.getUser('miembro');

    await interaction.deferReply({ ephemeral: true });

    const messages = await interaction.channel.messages.fetch({ limit: 100 });
    const filtered = messages
      .filter((message) => !target || message.author.id === target.id)
      .first(amount);

    const deleted = await interaction.channel.bulkDelete(filtered, true).catch(() => null);

    await interaction.editReply(
      deleted
        ? `Se eliminaron ${deleted.size} mensajes.`
        : 'No se pudieron eliminar los mensajes (pueden tener más de 14 días).',
    );
  },

  async untimeout(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    const result = await removeTimeout(moderation, member, {
      reason: interaction.options.getString('motivo') ?? undefined,
    });
    await reply(interaction, result.message);
  },

  async softban(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);
    const member = await resolveTarget(interaction);

    if (!moderation || !member) {
      await reply(interaction, 'No se encontró al miembro en este servidor.');
      return;
    }

    const result = await softbanMember(moderation, member, {
      reason: interaction.options.getString('motivo') ?? undefined,
      deleteDays: interaction.options.getInteger('dias') ?? undefined,
    });
    await reply(interaction, result.message);
  },

  async tempban(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);

    if (!moderation) {
      await reply(interaction, 'Este comando solo funciona en servidores registrados.');
      return;
    }

    const user = interaction.options.getUser('miembro', true);
    const parsed = parseDuration(interaction.options.getString('duracion', true));

    if (!parsed.valid) {
      await reply(interaction, `Duración no válida: ${parsed.error}`);
      return;
    }

    const result = await tempbanMember(
      moderation,
      { id: user.id, tag: user.tag },
      {
        reason: interaction.options.getString('motivo') ?? undefined,
        durationS: parsed.seconds,
        deleteDays: interaction.options.getInteger('dias') ?? undefined,
      },
    );
    await reply(interaction, result.message);
  },

  async massban(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);

    if (!moderation) {
      await reply(interaction, 'Este comando solo funciona en servidores registrados.');
      return;
    }

    const raw = interaction.options.getString('identificadores', true);
    const ids = raw.split(/[\s,]+/).filter(Boolean);

    await interaction.deferReply({ ephemeral: true });

    const result = await massbanUsers(moderation, ids, {
      reason: interaction.options.getString('motivo') ?? undefined,
      deleteDays: interaction.options.getInteger('dias') ?? undefined,
    });

    await interaction.editReply(result.message);
  },

  async report(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);

    if (!moderation) {
      await reply(interaction, 'Este comando solo funciona en servidores registrados.');
      return;
    }

    const config = await prisma.moduleSetting.findUnique({
      where: { guildId_module: { guildId: moderation.guildRecordId, module: 'moderation' } },
    });
    const settings = (config?.config ?? {}) as { reportChannelId?: string };

    if (!settings.reportChannelId) {
      await reply(interaction, 'El canal de reportes no está configurado.');
      return;
    }

    const result = await sendReport(moderation, {
      reporterId: interaction.user.id,
      reporterTag: interaction.user.tag,
      message: interaction.options.getString('motivo', true),
      channelId: settings.reportChannelId,
      jumpUrl: `https://discord.com/channels/${moderation.guild.id}/${interaction.channelId}`,
    });

    await reply(interaction, result.message);
  },

  async lockdown(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);

    if (!moderation || !interaction.guild) {
      await reply(interaction, 'Este comando solo funciona en servidores registrados.');
      return;
    }

    const sub = interaction.options.getSubcommand(true);
    const durationRaw = interaction.options.getString('duracion');
    let durationS: number | undefined;

    if (durationRaw) {
      const parsed = parseDuration(durationRaw);
      if (!parsed.valid) {
        await reply(interaction, `Duración no válida: ${parsed.error}`);
        return;
      }
      durationS = parsed.seconds;
    }

    await interaction.deferReply({ ephemeral: true });

    if (sub === 'servidor') {
      const channels = [...interaction.guild.channels.cache.values()].filter(
        (channel): channel is TextChannel =>
          channel.isTextBased() && 'permissionOverwrites' in channel,
      );

      const result = await setLockdown(moderation, channels, 'lock', {
        reason: interaction.options.getString('motivo') ?? undefined,
        durationS,
      });

      await interaction.editReply(result.message);
      return;
    }

    const result = await setLockdown(moderation, [interaction.channel as TextChannel], 'lock', {
      reason: interaction.options.getString('motivo') ?? undefined,
      durationS,
    });

    await interaction.editReply(result.message);
  },

  async unlock(context) {
    const { interaction } = context;
    const moderation = await resolveModerationContext(context);

    if (!moderation || !interaction.guild) {
      await reply(interaction, 'Este comando solo funciona en servidores registrados.');
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const channels =
      interaction.options.getString('alcance') === 'servidor'
        ? [...interaction.guild.channels.cache.values()].filter(
            (channel): channel is TextChannel =>
              channel.isTextBased() && 'permissionOverwrites' in channel,
          )
        : [interaction.channel as TextChannel];

    const result = await setLockdown(moderation, channels, 'unlock', {
      reason: interaction.options.getString('motivo') ?? undefined,
    });

    await interaction.editReply(result.message);
  },

  async notes(context) {
    const { interaction, botId } = context;
    const moderation = await resolveModerationContext(context);

    if (!moderation) {
      await reply(interaction, 'Este comando solo funciona en servidores registrados.');
      return;
    }

    const sub = interaction.options.getSubcommand(true);
    const user = interaction.options.getUser('miembro', true);

    if (sub === 'añadir') {
      const result = await addUserNote({
        botId,
        guildRecordId: moderation.guildRecordId,
        userId: user.id,
        content: interaction.options.getString('texto', true),
      });
      await reply(interaction, result.message);
      return;
    }

    if (sub === 'limpiar') {
      const removed = await clearUserNotes(botId, moderation.guildRecordId, user.id);
      await reply(interaction, `Se eliminaron ${removed} notas.`);
      return;
    }

    const notes = await listUserNotes(botId, moderation.guildRecordId, user.id);

    if (notes.length === 0) {
      await reply(interaction, 'Ese miembro no tiene notas.');
      return;
    }

    const description = notes
      .map((note) => `• ${note.content} — <t:${Math.floor(note.createdAt.getTime() / 1000)}:R>`)
      .join('\n');

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle(`Notas de ${user.tag}`)
          .setDescription(description.slice(0, 4000))
          .setColor(0x5865f2),
      ],
      ephemeral: true,
    });
  },
};

export function moderationCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  return commands
    .filter((command) => command.category === 'moderation')
    .map((command) => buildCommand(command.name));
}

export function hasModerationHandler(name: string): boolean {
  return name in handlers;
}

export async function runModerationCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  const handler = handlers[interaction.commandName];
  if (!handler) {
    return false;
  }
  await handler({ botId, interaction }, interaction);
  return true;
}
