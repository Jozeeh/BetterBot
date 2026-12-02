import {
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { DiscordLimits } from '@betterbot/discord';
import { runTag, createContext } from '@betterbot/tagscript';
import { resolveTagName } from '@betterbot/discord';
import { generatePublicId, shareUrl } from '@betterbot/core';
import { prisma } from '@betterbot/db/client';
import { TAG_MANAGE_SUBCOMMANDS, tagDeniedReason } from './tag-policy';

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

/**
 * Busca un tag por nombre o por alias. Carga los nombres y alias del servidor y
 * delega la decisión en `resolveTagName`, que prioriza el nombre del tag.
 */
export async function resolveTag(
  guildRecordId: string,
  requested: string,
): Promise<{
  tag: {
    id: string;
    name: string;
    content: string;
    uses: number;
    modOnly: boolean;
    nsfw: boolean;
  };
  viaAlias: boolean;
} | null> {
  const tags = await prisma.tag.findMany({
    where: { guildId: guildRecordId },
    select: {
      id: true,
      name: true,
      content: true,
      uses: true,
      modOnly: true,
      nsfw: true,
      aliases: { select: { name: true } },
    },
  });

  const lookup = tags.map((tag) => ({
    name: tag.name,
    aliases: tag.aliases.map((alias) => alias.name),
  }));

  const resolved = resolveTagName(requested, lookup);
  if (!resolved) {
    return null;
  }

  const match = tags.find((tag) => tag.name === resolved.tagName);
  if (!match) {
    return null;
  }

  return {
    tag: {
      id: match.id,
      name: match.name,
      content: match.content,
      uses: match.uses,
      modOnly: match.modOnly,
      nsfw: match.nsfw,
    },
    viaAlias: resolved.viaAlias,
  };
}

/**
 * Genera un identificador público que no exista. Reintenta unas pocas veces
 * para cubrir la colisión, que con 7 caracteres es improbable pero posible.
 */
async function uniquePublicId(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generatePublicId();
    const existing = await prisma.tag.findFirst({
      where: { publicId: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
  }

  throw new Error('No se pudo generar un identificador público único');
}

export function contentCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const tag = new SlashCommandBuilder()
    .setName('tag')
    .setDescription('Gestiona los tags del servidor')
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los tags disponibles'))
    .addSubcommand((sub) =>
      sub
        .setName('ver')
        .setDescription('Muestra el contenido de un tag')
        .addStringOption((option) =>
          option.setName('nombre').setDescription('Nombre del tag').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('crear')
        .setDescription('Crea un tag')
        .addStringOption((option) =>
          option.setName('nombre').setDescription('Nombre del tag').setRequired(true),
        )
        .addStringOption((option) =>
          option.setName('contenido').setDescription('Contenido').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('borrar')
        .setDescription('Elimina un tag')
        .addStringOption((option) =>
          option.setName('nombre').setDescription('Nombre del tag').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('compartir')
        .setDescription('Genera un enlace público para el tag')
        .addStringOption((option) =>
          option.setName('nombre').setDescription('Nombre del tag').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('dejar-de-compartir')
        .setDescription('Desactiva el enlace público del tag')
        .addStringOption((option) =>
          option.setName('nombre').setDescription('Nombre del tag').setRequired(true),
        ),
    )
    .toJSON();

  const embed = new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Crea un embed en el canal actual')
    .addStringOption((option) =>
      option.setName('titulo').setDescription('Título del embed').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('descripcion').setDescription('Descripción del embed').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('color').setDescription('Color en hexadecimal, por ejemplo FF0000'),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [tag, embed];
}

export async function runContentCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  const name = interaction.commandName;

  if (name !== 'tag' && name !== 'embed') {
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

  if (name === 'embed') {
    const title = interaction.options.getString('titulo', true).slice(0, DiscordLimits.embedTitle);
    const description = interaction.options
      .getString('descripcion', true)
      .slice(0, DiscordLimits.embedDescription);
    const colorInput = interaction.options.getString('color') ?? '5865f2';
    const color = /^[0-9a-f]{6}$/i.test(colorInput) ? Number.parseInt(colorInput, 16) : 0x5865f2;

    const channel = interaction.channel;
    if (!channel || !channel.isTextBased() || !('send' in channel)) {
      await reply(interaction, 'Este canal no admite embeds.');
      return true;
    }

    const message = await channel.send({
      embeds: [new EmbedBuilder().setTitle(title).setDescription(description).setColor(color)],
    });

    if (message) {
      await prisma.embedMessage.create({
        data: {
          botId,
          guildId: recordId,
          channelId: message.channelId,
          messageId: message.id,
          json: { title, description, color } as never,
        },
      });
    }

    await reply(interaction, 'Embed enviado.');
    return true;
  }

  const sub = interaction.options.getSubcommand(true);
  const canManage = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages) ?? false;

  if (TAG_MANAGE_SUBCOMMANDS.has(sub) && !canManage) {
    await reply(interaction, 'Necesitas el permiso de gestionar mensajes para hacer eso.');
    return true;
  }

  if (sub === 'listar') {
    const tags = await prisma.tag.findMany({
      where: { botId, guildId: recordId },
      select: { name: true },
      orderBy: { name: 'asc' },
      take: 50,
    });
    await reply(
      interaction,
      tags.length === 0 ? 'No hay tags creados.' : `Tags: ${tags.map((t) => t.name).join(', ')}`,
    );
    return true;
  }

  const tagName = interaction.options.getString('nombre', true).trim().toLowerCase();

  if (sub === 'ver') {
    const resolved = await resolveTag(recordId, tagName);
    if (!resolved) {
      await reply(interaction, 'Ese tag no existe.');
      return true;
    }

    const tag = resolved.tag;
    const channel = interaction.channel;
    const denied = tagDeniedReason(tag, {
      canManage,
      nsfwChannel: Boolean(channel && 'nsfw' in channel && channel.nsfw),
    });
    if (denied) {
      await reply(interaction, denied);
      return true;
    }

    await prisma.tag.update({ where: { id: tag.id }, data: { uses: { increment: 1 } } });

    const result = runTag(
      tag.content,
      createContext({
        args: tagName,
        message: tagName,
        uses: tag.uses + 1,
        userId: interaction.user.id,
        userName: interaction.user.username,
        channelId: interaction.channelId,
        channelName: interaction.channel?.isTextBased() ? 'canal' : '',
        serverId: interaction.guildId,
        serverName: interaction.guild?.name ?? '',
        memberCount: interaction.guild?.memberCount ?? 0,
      }),
    );

    for (const effect of result.sideEffects) {
      if (effect.type === 'react' && interaction.channel?.isTextBased()) {
        await interaction.reply({ content: result.output.slice(0, 2000) || '\u200b' });
        const message = await interaction.fetchReply();
        await message.react(effect.emoji).catch(() => undefined);
        return true;
      }
    }

    await interaction.reply({
      content: result.output.slice(0, 2000) || 'El tag no produjo ningún texto.',
    });
    return true;
  }

  if (sub === 'crear') {
    const content = interaction.options.getString('contenido', true);
    if (!/^[a-z0-9_-]{1,32}$/.test(tagName)) {
      await reply(interaction, 'El nombre debe usar letras, números, guion o guion bajo.');
      return true;
    }
    if (content.length > DiscordLimits.tagContent) {
      await reply(
        interaction,
        `El contenido supera el máximo de ${DiscordLimits.tagContent} caracteres.`,
      );
      return true;
    }

    const existing = await prisma.tag.findFirst({
      where: { botId, guildId: recordId, name: tagName },
    });
    if (existing) {
      await reply(interaction, 'Ya existe un tag con ese nombre.');
      return true;
    }

    await prisma.tag.create({
      data: {
        botId,
        guildId: recordId,
        name: tagName,
        content,
      },
    });
    await reply(interaction, `Tag \`${tagName}\` creado.`);
    return true;
  }

  if (sub === 'compartir') {
    const target = await resolveTag(recordId, tagName);
    if (!target) {
      await reply(interaction, 'Ese tag no existe.');
      return true;
    }

    if (target.tag.nsfw) {
      await reply(
        interaction,
        'No se puede compartir un tag marcado como NSFW. Desactiva esa opción primero.',
      );
      return true;
    }

    const publicId = await uniquePublicId();

    await prisma.tag.update({
      where: { id: target.tag.id },
      data: { shared: true, publicId },
    });

    const baseUrl = process.env.APP_URL ?? 'http://localhost:3000';
    await reply(
      interaction,
      `Enlace público de \`${target.tag.name}\`: ${shareUrl(baseUrl, publicId)}`,
    );
    return true;
  }

  if (sub === 'dejar-de-compartir') {
    const target = await resolveTag(recordId, tagName);
    if (!target) {
      await reply(interaction, 'Ese tag no existe.');
      return true;
    }

    await prisma.tag.update({
      where: { id: target.tag.id },
      data: { shared: false, publicId: null },
    });

    await reply(interaction, `El tag \`${target.tag.name}\` ya no está compartido.`);
    return true;
  }

  const target = await resolveTag(recordId, tagName);
  if (!target) {
    await reply(interaction, 'Ese tag no existe.');
    return true;
  }

  await prisma.tag.delete({ where: { id: target.tag.id } });

  await reply(
    interaction,
    target.viaAlias
      ? `Tag \`${target.tag.name}\` eliminado (resuelto desde el alias \`${tagName}\`).`
      : `Tag \`${tagName}\` eliminado.`,
  );
  return true;
}
