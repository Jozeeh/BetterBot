import {
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type User,
} from 'discord.js';
import {
  chunkPermissionLabels,
  describeCharacters,
  dumpMembers,
  formatMemberList,
  formatServerInfo,
  joinPosition,
  summarizePermissions,
  type MemberDumpEntry,
  type MemberDumpMode,
} from '@betterbot/discord';

const DUMP_MODES: Array<{ name: string; value: MemberDumpMode }> = [
  { name: 'Cuentas más nuevas', value: 'youngest' },
  { name: 'Cuentas más antiguas', value: 'oldest' },
  { name: 'Entradas más recientes', value: 'newusers' },
  { name: 'Miembros más antiguos', value: 'oldusers' },
  { name: 'Primeros en entrar', value: 'joinfirst' },
  { name: 'Últimos en entrar', value: 'joinlast' },
];

async function reply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  await interaction.reply({ content, ephemeral: true });
}

export function infoCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const members = new SlashCommandBuilder()
    .setName('members')
    .setDescription('Listados de miembros del servidor')
    .addSubcommand((sub) =>
      sub
        .setName('informacion')
        .setDescription('Muestra un listado de miembros')
        .addStringOption((option) =>
          option
            .setName('tipo')
            .setDescription('Criterio del listado')
            .setRequired(true)
            .addChoices(...DUMP_MODES),
        )
        .addIntegerOption((option) =>
          option
            .setName('cantidad')
            .setDescription('Cuántos miembros mostrar (1-50)')
            .setMinValue(1)
            .setMaxValue(50),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('puesto')
        .setDescription('Muestra el puesto de entrada de un miembro')
        .addUserOption((option) => option.setName('miembro').setDescription('Miembro')),
    )
    .toJSON();

  const avatars = new SlashCommandBuilder()
    .setName('avatars')
    .setDescription('Muestra los avatares de un miembro')
    .addUserOption((option) => option.setName('miembro').setDescription('Miembro'))
    .addBooleanOption((option) =>
      option.setName('global').setDescription('Incluye también el avatar global'),
    )
    .toJSON();

  const serverinfo = new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Muestra información del servidor')
    .toJSON();

  const charinfo = new SlashCommandBuilder()
    .setName('charinfo')
    .setDescription('Muestra información sobre los caracteres de un texto')
    .addStringOption((option) =>
      option.setName('texto').setDescription('Texto a analizar').setRequired(true),
    )
    .toJSON();

  const permissions = new SlashCommandBuilder()
    .setName('permissions')
    .setDescription('Muestra los permisos de un miembro o del bot')
    .addSubcommand((sub) =>
      sub
        .setName('miembro')
        .setDescription('Permisos de un miembro en el canal actual')
        .addUserOption((option) => option.setName('miembro').setDescription('Miembro')),
    )
    .addSubcommand((sub) =>
      sub.setName('bot').setDescription('Permisos del bot en el canal actual'),
    )
    .toJSON();

  return [members, avatars, serverinfo, charinfo, permissions];
}

function toDumpEntry(member: GuildMember): MemberDumpEntry {
  return {
    id: member.id,
    displayName: member.displayName,
    joinedAt: member.joinedTimestamp ?? Date.now(),
    createdAt: member.user.createdTimestamp,
    bot: member.user.bot,
  };
}

async function handleMembers(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild) {
    await reply(interaction, 'Este comando solo funciona en servidores.');
    return;
  }

  const sub = interaction.options.getSubcommand(true);
  await interaction.deferReply({ ephemeral: true });

  const fetched = await interaction.guild.members.fetch();
  const entries = [...fetched.values()].map(toDumpEntry);

  if (sub === 'puesto') {
    const user = interaction.options.getUser('miembro') ?? interaction.user;
    const position = joinPosition(entries, user.id);

    if (position === null) {
      await interaction.editReply('No se encontró al miembro en el servidor.');
      return;
    }

    await interaction.editReply(
      `${user.username} fue el miembro número **${position}** en entrar al servidor.`,
    );
    return;
  }

  const mode = interaction.options.getString('tipo', true) as MemberDumpMode;
  const limit = interaction.options.getInteger('cantidad') ?? 10;
  const result = dumpMembers(entries, mode, limit);

  const label = DUMP_MODES.find((entry) => entry.value === mode)?.name ?? mode;
  const description = formatMemberList(result);

  await interaction.editReply({
    embeds: [
      new EmbedBuilder()
        .setTitle(`${label} · ${result.total} miembros`)
        .setDescription(description)
        .setColor(0x5865f2)
        .setFooter({
          text: result.truncated
            ? `Mostrando ${result.entries.length} de ${result.total}`
            : `Total: ${result.total}`,
        }),
    ],
  });
}

async function handleAvatars(interaction: ChatInputCommandInteraction): Promise<void> {
  const user: User = interaction.options.getUser('miembro') ?? interaction.user;
  const global = interaction.options.getBoolean('global') ?? false;
  const member = interaction.guild
    ? await interaction.guild.members.fetch(user.id).catch(() => null)
    : null;

  const embed = new EmbedBuilder().setTitle(`Avatares de ${user.username}`).setColor(0x5865f2);

  const serverAvatar = member?.displayAvatarURL({ extension: 'png', size: 512 }) ?? null;
  const globalAvatar = user.displayAvatarURL({ extension: 'png', size: 512 });

  embed.addFields({
    name: 'Avatar del servidor',
    value: serverAvatar ? `[Ver](${serverAvatar})` : 'No definido',
    inline: true,
  });

  if (global) {
    embed.addFields({ name: 'Avatar global', value: `[Ver](${globalAvatar})`, inline: true });
  }

  embed.setImage(serverAvatar ?? globalAvatar);
  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleServerInfo(interaction: ChatInputCommandInteraction): Promise<void> {
  const guild = interaction.guild;
  if (!guild) {
    await reply(interaction, 'Este comando solo funciona en servidores.');
    return;
  }

  const lines = formatServerInfo({
    name: guild.name,
    id: guild.id,
    ownerId: guild.ownerId,
    memberCount: guild.memberCount,
    channelCount: guild.channels.cache.size,
    roleCount: guild.roles.cache.size,
    emojiCount: guild.emojis.cache.size,
    boostLevel: guild.premiumTier,
    boostCount: guild.premiumSubscriptionCount ?? 0,
    createdAt: guild.createdTimestamp,
    verificationLevel: String(guild.verificationLevel),
  });

  const embed = new EmbedBuilder()
    .setTitle(guild.name)
    .setDescription(lines.join('\n'))
    .setColor(0x5865f2)
    .setThumbnail(guild.iconURL({ size: 256 }));

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleCharInfo(interaction: ChatInputCommandInteraction): Promise<void> {
  const text = interaction.options.getString('texto', true);
  const characters = describeCharacters(text, 15);

  const description = characters
    .map((entry) => `**${entry.name}** — ${entry.codePoint} · ${entry.category}`)
    .join('\n');

  await interaction.reply({
    embeds: [
      new EmbedBuilder()
        .setTitle('Información de caracteres')
        .setDescription(description.slice(0, 4000) || 'Sin caracteres.')
        .setColor(0x5865f2),
    ],
    ephemeral: true,
  });
}

async function handlePermissions(interaction: ChatInputCommandInteraction): Promise<void> {
  const sub = interaction.options.getSubcommand(true);
  const channel = interaction.channel;

  if (!channel || !interaction.guild) {
    await reply(interaction, 'Este comando solo funciona en un canal de servidor.');
    return;
  }

  const target =
    sub === 'bot'
      ? interaction.guild.members.me
      : await interaction.guild.members
          .fetch(interaction.options.getUser('miembro')?.id ?? interaction.user.id)
          .catch(() => null);

  if (!target) {
    await reply(interaction, 'No se encontró al miembro.');
    return;
  }

  const permissions = 'permissionsFor' in channel ? channel.permissionsFor(target) : null;
  const names = permissions
    ? Object.keys(PermissionFlagsBits).filter((name) =>
        permissions.has(name as keyof typeof PermissionFlagsBits),
      )
    : [];

  const summary = summarizePermissions(names);
  const chunks = chunkPermissionLabels(summary.granted);

  const embed = new EmbedBuilder()
    .setTitle(`Permisos de ${target.user.username}`)
    .setColor(summary.missing.length === 0 ? 0x3ba55d : 0xfaa61a)
    .setDescription(
      summary.administrator
        ? 'Tiene el permiso **Administrador**, que concede todo.'
        : `Permisos en <#${channel.id}> (${summary.granted.length}).`,
    );

  if (chunks[0]) {
    embed.addFields({ name: 'Concedidos', value: chunks[0] });
  }

  if (summary.missing.length > 0) {
    const missingChunks = chunkPermissionLabels(summary.missing);
    if (missingChunks[0]) {
      embed.addFields({ name: 'Faltan para funciones del bot', value: missingChunks[0] });
    }
  }

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

export async function runInfoCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  switch (interaction.commandName) {
    case 'members':
      await handleMembers(interaction);
      return true;
    case 'avatars':
      await handleAvatars(interaction);
      return true;
    case 'serverinfo':
      await handleServerInfo(interaction);
      return true;
    case 'charinfo':
      await handleCharInfo(interaction);
      return true;
    case 'permissions':
      await handlePermissions(interaction);
      return true;
    default:
      return false;
  }
}
