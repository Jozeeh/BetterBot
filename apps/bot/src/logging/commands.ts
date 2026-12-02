import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { LOG_EVENT_LABELS, LOG_EVENTS } from './events';

async function guildRecordId(botId: string, discordId: string): Promise<string | null> {
  const guild = await prisma.guild.findFirst({
    where: { botId, discordId },
    select: { id: true },
  });
  return guild?.id ?? null;
}

async function reply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  await interaction.reply({ content, ephemeral: true });
}

export function logCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const log = new SlashCommandBuilder()
    .setName('log')
    .setDescription('Configura el registro de eventos')
    .addSubcommand((sub) =>
      sub
        .setName('canal')
        .setDescription('Establece el canal por defecto de registros')
        .addChannelOption((option) =>
          option.setName('canal').setDescription('Canal').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('activar')
        .setDescription('Activa un evento de registro')
        .addStringOption((option) =>
          option
            .setName('evento')
            .setDescription('Evento')
            .setRequired(true)
            .addChoices(
              ...Object.keys(LOG_EVENTS).map((key) => ({
                name: LOG_EVENT_LABELS[key] ?? key,
                value: key,
              })),
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('desactivar')
        .setDescription('Desactiva un evento de registro')
        .addStringOption((option) =>
          option
            .setName('evento')
            .setDescription('Evento')
            .setRequired(true)
            .addChoices(
              ...Object.keys(LOG_EVENTS).map((key) => ({
                name: LOG_EVENT_LABELS[key] ?? key,
                value: key,
              })),
            ),
        ),
    )
    .addSubcommand((sub) => sub.setName('estado').setDescription('Muestra la configuración actual'))
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [log];
}

export async function runLogCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  if (interaction.commandName !== 'log') {
    return false;
  }

  if (!interaction.guildId) {
    await reply(interaction, 'Este comando solo funciona en servidores.');
    return true;
  }

  const recordId = await guildRecordId(botId, interaction.guildId);
  if (!recordId) {
    await reply(interaction, 'Este servidor todavía no está registrado.');
    return true;
  }

  const sub = interaction.options.getSubcommand(true);
  const config = await prisma.logConfig.findUnique({ where: { guildId: recordId } });

  if (sub === 'canal') {
    const channel = interaction.options.getChannel('canal', true);
    await prisma.logConfig.upsert({
      where: { guildId: recordId },
      update: { channelId: channel.id },
      create: { botId, guildId: recordId, channelId: channel.id },
    });
    await reply(interaction, `Canal de registros establecido en <#${channel.id}>.`);
    return true;
  }

  if (sub === 'estado') {
    const mask = config?.eventMask ?? 0;
    const active = Object.entries(LOG_EVENTS)
      .filter(([, bit]) => (mask & bit) !== 0)
      .map(([key]) => LOG_EVENT_LABELS[key] ?? key);

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle('Configuración de registros')
          .setColor(0x5865f2)
          .addFields(
            {
              name: 'Canal por defecto',
              value: config?.channelId ? `<#${config.channelId}>` : 'Sin configurar',
            },
            {
              name: 'Eventos activos',
              value: active.length > 0 ? active.join(', ') : 'Ninguno',
            },
          ),
      ],
      ephemeral: true,
    });
    return true;
  }

  const eventKey = interaction.options.getString('evento', true);
  const bit = LOG_EVENTS[eventKey];

  if (!bit) {
    await reply(interaction, 'Evento no válido.');
    return true;
  }

  const current = config?.eventMask ?? 0;
  const next = sub === 'activar' ? current | bit : current & ~bit;

  await prisma.logConfig.upsert({
    where: { guildId: recordId },
    update: { eventMask: next },
    create: { botId, guildId: recordId, eventMask: next },
  });

  await reply(
    interaction,
    sub === 'activar'
      ? `Evento **${LOG_EVENT_LABELS[eventKey] ?? eventKey}** activado.`
      : `Evento **${LOG_EVENT_LABELS[eventKey] ?? eventKey}** desactivado.`,
  );
  return true;
}
