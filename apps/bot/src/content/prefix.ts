import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { DiscordLimits } from '@betterbot/discord';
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

export function prefixCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const prefix = new SlashCommandBuilder()
    .setName('prefix')
    .setDescription('Gestiona los prefijos de los tags')
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los prefijos actuales'))
    .addSubcommand((sub) =>
      sub
        .setName('añadir')
        .setDescription('Añade un prefijo')
        .addStringOption((option) =>
          option.setName('prefijo').setDescription('Prefijo').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('quitar')
        .setDescription('Quita un prefijo')
        .addStringOption((option) =>
          option.setName('prefijo').setDescription('Prefijo').setRequired(true),
        ),
    )
    .addSubcommand((sub) => sub.setName('limpiar').setDescription('Elimina todos los prefijos'))
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [prefix];
}

export async function readPrefixes(guildRecordId: string): Promise<string[]> {
  const config = await prisma.guildConfig.findUnique({
    where: { guildId: guildRecordId },
    select: { prefixes: true },
  });

  if (!config) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(config.prefixes);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === 'string')
      : [];
  } catch {
    return [];
  }
}

async function writePrefixes(
  botId: string,
  guildRecordId: string,
  prefixes: string[],
): Promise<void> {
  await prisma.guildConfig.upsert({
    where: { guildId: guildRecordId },
    update: { prefixes: JSON.stringify(prefixes) },
    create: { botId, guildId: guildRecordId, prefixes: JSON.stringify(prefixes) },
  });
}

export async function runPrefixCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  if (interaction.commandName !== 'prefix') {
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

  const sub = interaction.options.getSubcommand(true);
  const current = await readPrefixes(guild.id);

  if (sub === 'listar') {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle('Prefijos de tags')
          .setDescription(
            current.length > 0 ? current.map((p) => `\`${p}\``).join(', ') : 'Ninguno',
          )
          .setColor(0x5865f2),
      ],
      ephemeral: true,
    });
    return true;
  }

  if (sub === 'limpiar') {
    await writePrefixes(botId, guild.id, []);
    await reply(interaction, 'Se eliminaron todos los prefijos.');
    return true;
  }

  const value = interaction.options.getString('prefijo', true);

  if (sub === 'añadir') {
    if (current.includes(value)) {
      await reply(interaction, 'Ese prefijo ya está configurado.');
      return true;
    }
    if (current.length >= DiscordLimits.prefixes) {
      await reply(interaction, `No puedes tener más de ${DiscordLimits.prefixes} prefijos.`);
      return true;
    }
    await writePrefixes(botId, guild.id, [...current, value]);
    await reply(interaction, `Prefijo \`${value}\` añadido.`);
    return true;
  }

  if (!current.includes(value)) {
    await reply(interaction, 'Ese prefijo no está configurado.');
    return true;
  }

  await writePrefixes(
    botId,
    guild.id,
    current.filter((entry) => entry !== value),
  );
  await reply(interaction, `Prefijo \`${value}\` eliminado.`);
  return true;
}
