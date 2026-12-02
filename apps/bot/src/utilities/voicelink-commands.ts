import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type Role,
  type VoiceChannel,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';

async function reply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  await interaction.reply({ content, ephemeral: true });
}

export function voiceLinkCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const voicelink = new SlashCommandBuilder()
    .setName('voicelink')
    .setDescription('Gestiona los roles vinculados a canales de voz')
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los enlaces de voz'))
    .addSubcommand((sub) =>
      sub
        .setName('añadir')
        .setDescription('Vincula un rol a un canal de voz')
        .addChannelOption((option) =>
          option.setName('canal').setDescription('Canal de voz').setRequired(true),
        )
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a asignar').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('quitar')
        .setDescription('Elimina el enlace de un canal')
        .addChannelOption((option) =>
          option.setName('canal').setDescription('Canal de voz').setRequired(true),
        ),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [voicelink];
}

export async function runVoiceLinkCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  if (interaction.commandName !== 'voicelink') {
    return false;
  }

  if (!interaction.guildId) {
    await reply(interaction, 'Este comando solo funciona en servidores.');
    return true;
  }

  const guild = await prisma.guild.findFirst({
    where: { botId, discordId: interaction.guildId },
    select: { id: true },
  });

  if (!guild) {
    await reply(interaction, 'Este servidor todavía no está registrado.');
    return true;
  }

  const sub = interaction.options.getSubcommand(true);

  if (sub === 'listar') {
    const links = await prisma.voiceLink.findMany({
      where: { botId, guildId: guild.id },
      select: { channelId: true, roleId: true },
    });

    await reply(
      interaction,
      links.length === 0
        ? 'No hay enlaces de voz configurados.'
        : links.map((link) => `<#${link.channelId}> → <@&${link.roleId}>`).join('\n'),
    );
    return true;
  }

  const channel = interaction.options.getChannel('canal', true) as VoiceChannel;

  if (channel.type !== 2 && channel.type !== 13) {
    await reply(interaction, 'El canal debe ser de voz.');
    return true;
  }

  if (sub === 'quitar') {
    const removed = await prisma.voiceLink.deleteMany({
      where: { botId, guildId: guild.id, channelId: channel.id },
    });
    await reply(
      interaction,
      removed.count > 0 ? 'Enlace de voz eliminado.' : 'Ese canal no tenía enlace.',
    );
    return true;
  }

  const role = interaction.options.getRole('rol', true) as Role;

  await prisma.voiceLink.upsert({
    where: { guildId_channelId: { guildId: guild.id, channelId: channel.id } },
    update: { roleId: role.id },
    create: { botId, guildId: guild.id, channelId: channel.id, roleId: role.id },
  });

  await reply(interaction, `Se asignará <@&${role.id}> al entrar en <#${channel.id}>.`);
  return true;
}
