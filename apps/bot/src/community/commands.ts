import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { parseDuration, formatDuration } from '@betterbot/core';
import { prisma } from '@betterbot/db/client';

async function guildRecord(botId: string, discordId: string) {
  return prisma.guild.findFirst({
    where: { botId, discordId },
    select: { id: true },
  });
}

async function reply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  await interaction.reply({ content, ephemeral: true });
}

export function communityCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const suggest = new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Envía una sugerencia')
    .addStringOption((option) =>
      option.setName('texto').setDescription('Tu sugerencia').setRequired(true),
    )
    .toJSON();

  const poll = new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Crea una encuesta')
    .addStringOption((option) =>
      option.setName('pregunta').setDescription('Pregunta').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('opciones').setDescription('Opciones separadas por |').setRequired(true),
    )
    .addBooleanOption((option) =>
      option.setName('multiple').setDescription('Permitir varios votos'),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  const giveaway = new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Gestiona sorteos')
    .addSubcommand((sub) =>
      sub
        .setName('crear')
        .setDescription('Crea un sorteo')
        .addStringOption((option) =>
          option.setName('premio').setDescription('Premio').setRequired(true),
        )
        .addStringOption((option) =>
          option.setName('duracion').setDescription('Por ejemplo 2h o 1d').setRequired(true),
        )
        .addIntegerOption((option) =>
          option
            .setName('ganadores')
            .setDescription('Número de ganadores')
            .setMinValue(1)
            .setMaxValue(20),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('terminar')
        .setDescription('Termina un sorteo antes de tiempo')
        .addStringOption((option) =>
          option.setName('id').setDescription('Identificador del sorteo').setRequired(true),
        ),
    )
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los sorteos activos'))
    .setDefaultMemberPermissions(0n)
    .toJSON();

  const reminder = new SlashCommandBuilder()
    .setName('reminder')
    .setDescription('Gestiona recordatorios')
    .addSubcommand((sub) =>
      sub
        .setName('crear')
        .setDescription('Crea un recordatorio')
        .addStringOption((option) =>
          option.setName('tiempo').setDescription('Por ejemplo 10m o 2h').setRequired(true),
        )
        .addStringOption((option) =>
          option.setName('texto').setDescription('Qué recordar').setRequired(true),
        ),
    )
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra tus recordatorios'))
    .addSubcommand((sub) =>
      sub
        .setName('borrar')
        .setDescription('Elimina un recordatorio')
        .addIntegerOption((option) =>
          option.setName('id').setDescription('Identificador').setRequired(true),
        ),
    )
    .toJSON();

  return [suggest, poll, giveaway, reminder];
}

export async function runCommunityCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  const name = interaction.commandName;
  if (!['suggest', 'poll', 'giveaway', 'reminder'].includes(name)) {
    return false;
  }

  if (!interaction.guildId) {
    await reply(interaction, 'Este comando solo funciona en servidores.');
    return true;
  }

  const guild = await guildRecord(botId, interaction.guildId);
  if (!guild) {
    await reply(interaction, 'Este servidor todavía no está registrado.');
    return true;
  }

  if (name === 'suggest') {
    const content = interaction.options.getString('texto', true);
    const settings = await prisma.moduleSetting.findUnique({
      where: { guildId_module: { guildId: guild.id, module: 'suggestions' } },
    });
    const config = (settings?.config ?? {}) as { channelId?: string };
    const channelId = config.channelId;

    const channel = channelId
      ? await interaction.guild?.channels.fetch(channelId).catch(() => null)
      : null;

    if (!channel?.isTextBased() || !('send' in channel)) {
      await reply(interaction, 'El canal de sugerencias no está configurado.');
      return true;
    }

    const count = await prisma.suggestion.count({ where: { botId, guildId: guild.id } });

    const suggestion = await prisma.suggestion.create({
      data: {
        botId,
        guildId: guild.id,
        number: count + 1,
        authorId: interaction.user.id,
        content,
        channelId: channel.id,
      },
    });

    const message = await channel.send({
      embeds: [
        new EmbedBuilder()
          .setAuthor({ name: `Sugerencia #${suggestion.number}` })
          .setDescription(content.slice(0, 4000))
          .setColor(0x5865f2)
          .addFields(
            { name: 'A favor', value: '0', inline: true },
            { name: 'En contra', value: '0', inline: true },
            { name: 'Balance', value: '0', inline: true },
          )
          .setFooter({ text: `Enviada por ${interaction.user.username}` }),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`suggestion:${suggestion.id}:1`)
            .setLabel('A favor')
            .setEmoji('👍')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`suggestion:${suggestion.id}:-1`)
            .setLabel('En contra')
            .setEmoji('👎')
            .setStyle(ButtonStyle.Danger),
        ),
      ],
    });

    await prisma.suggestion.update({
      where: { id: suggestion.id },
      data: { messageId: message.id },
    });

    await reply(interaction, 'Sugerencia enviada.');
    return true;
  }

  if (name === 'poll') {
    const question = interaction.options.getString('pregunta', true);
    const options = interaction.options
      .getString('opciones', true)
      .split('|')
      .map((value) => value.trim())
      .filter(Boolean)
      .slice(0, 10);

    if (options.length < 2) {
      await reply(interaction, 'Necesitas al menos dos opciones separadas por |.');
      return true;
    }

    const description = options.map((option, index) => `${index + 1}. ${option}`).join('\n');

    const poll = await prisma.poll.create({
      data: {
        botId,
        guildId: guild.id,
        channelId: interaction.channelId,
        question,
        multi: interaction.options.getBoolean('multiple') ?? false,
        options: {
          create: options.map((label, index) => ({ label, position: index })),
        },
      },
      include: { options: true },
    });

    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    let current = new ActionRowBuilder<ButtonBuilder>();

    for (const option of poll.options.slice(0, 10)) {
      if (current.components.length === 5) {
        rows.push(current);
        current = new ActionRowBuilder<ButtonBuilder>();
      }
      current.addComponents(
        new ButtonBuilder()
          .setCustomId(`poll:${poll.id}:${option.id}`)
          .setLabel(`${option.position + 1}. ${option.label}`.slice(0, 80))
          .setStyle(ButtonStyle.Secondary),
      );
    }
    if (current.components.length > 0) {
      rows.push(current);
    }

    const message = await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle(question.slice(0, 256))
          .setDescription(description)
          .setColor(0xfaa61a)
          .setFooter({
            text: poll.multi ? 'Puedes votar varias opciones' : 'Un voto por persona',
          }),
      ],
      components: rows,
      fetchReply: true,
    });

    await prisma.poll.update({
      where: { id: poll.id },
      data: { messageId: message.id },
    });
    return true;
  }

  if (name === 'giveaway') {
    const sub = interaction.options.getSubcommand(true);

    if (sub === 'listar') {
      const active = await prisma.giveaway.findMany({
        where: { botId, guildId: guild.id, status: 'active' },
        orderBy: { endsAt: 'asc' },
      });
      await reply(
        interaction,
        active.length === 0
          ? 'No hay sorteos activos.'
          : active
              .map(
                (entry) =>
                  `\`${entry.id}\` — ${entry.prize} (termina <t:${Math.floor(entry.endsAt.getTime() / 1000)}:R>)`,
              )
              .join('\n'),
      );
      return true;
    }

    if (sub === 'terminar') {
      const id = interaction.options.getString('id', true);
      const updated = await prisma.giveaway.updateMany({
        where: { id, botId, guildId: guild.id, status: 'active' },
        data: { status: 'ended', endsAt: new Date() },
      });
      await reply(interaction, updated.count > 0 ? 'Sorteo finalizado.' : 'Sorteo no encontrado.');
      return true;
    }

    const prize = interaction.options.getString('premio', true);
    const duration = parseDuration(interaction.options.getString('duracion', true));

    if (!duration.valid) {
      await reply(interaction, `Duración no válida: ${duration.error}`);
      return true;
    }

    const winners = interaction.options.getInteger('ganadores') ?? 1;

    const giveaway = await prisma.giveaway.create({
      data: {
        botId,
        guildId: guild.id,
        channelId: interaction.channelId,
        prize,
        winners,
        endsAt: new Date(Date.now() + duration.seconds * 1000),
        hostId: interaction.user.id,
      },
    });

    const message = await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle(`Sorteo: ${prize}`)
          .setDescription(
            `Participa con el botón.\nTermina en ${formatDuration(duration.seconds)}.\nGanadores: ${winners}`,
          )
          .setColor(0x3ba55d),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`giveaway:${giveaway.id}`)
            .setLabel('Participar')
            .setStyle(ButtonStyle.Success),
        ),
      ],
      fetchReply: true,
    });

    await prisma.giveaway.update({
      where: { id: giveaway.id },
      data: { messageId: message.id },
    });
    return true;
  }

  const sub = interaction.options.getSubcommand(true);

  if (sub === 'crear') {
    const duration = parseDuration(interaction.options.getString('tiempo', true));
    if (!duration.valid) {
      await reply(interaction, `Duración no válida: ${duration.error}`);
      return true;
    }

    const reminder = await prisma.reminder.create({
      data: {
        botId,
        guildId: guild.id,
        userId: interaction.user.id,
        channelId: interaction.channelId,
        content: interaction.options.getString('texto', true),
        dueAt: new Date(Date.now() + duration.seconds * 1000),
      },
    });

    await reply(
      interaction,
      `Recordatorio creado para dentro de ${formatDuration(duration.seconds)} (id ${reminder.id.slice(-6)}).`,
    );
    return true;
  }

  if (sub === 'listar') {
    const reminders = await prisma.reminder.findMany({
      where: { botId, guildId: guild.id, userId: interaction.user.id, completedAt: null },
      orderBy: { dueAt: 'asc' },
      take: 20,
    });

    await reply(
      interaction,
      reminders.length === 0
        ? 'No tienes recordatorios pendientes.'
        : reminders
            .map(
              (entry) =>
                `\`${entry.id.slice(-6)}\` — ${entry.content} (<t:${Math.floor(entry.dueAt.getTime() / 1000)}:R>)`,
            )
            .join('\n'),
    );
    return true;
  }

  const id = interaction.options.getInteger('id', true);
  const reminders = await prisma.reminder.findMany({
    where: { botId, guildId: guild.id, userId: interaction.user.id, completedAt: null },
  });

  const target = reminders.find((entry) => entry.id.endsWith(String(id)));
  if (!target) {
    await reply(interaction, 'No se encontró ese recordatorio.');
    return true;
  }

  await prisma.reminder.delete({ where: { id: target.id } });
  await reply(interaction, 'Recordatorio eliminado.');
  return true;
}
