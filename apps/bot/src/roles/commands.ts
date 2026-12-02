import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type Role,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { parseDuration, formatDuration } from '@betterbot/core';
import { prisma } from '@betterbot/db/client';
import {
  addRoles,
  createTempRole,
  listAutoroles,
  removeRoles,
  scheduleTimedRoles,
} from './service';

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

export function roleCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const autorole = new SlashCommandBuilder()
    .setName('autorole')
    .setDescription('Gestiona los roles que se asignan al entrar al servidor')
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los autoroles'))
    .addSubcommand((sub) =>
      sub
        .setName('añadir')
        .setDescription('Añade un rol automático')
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a asignar').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('quitar')
        .setDescription('Quita un rol automático')
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a quitar').setRequired(true),
        ),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  const timedrole = new SlashCommandBuilder()
    .setName('timedrole')
    .setDescription('Gestiona los roles que se asignan tras un tiempo')
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los roles programados'))
    .addSubcommand((sub) =>
      sub
        .setName('añadir')
        .setDescription('Programa un rol para nuevos miembros')
        .addStringOption((option) =>
          option.setName('tiempo').setDescription('Por ejemplo 2h o 3d').setRequired(true),
        )
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a asignar').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('quitar')
        .setDescription('Elimina un rol programado')
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a quitar').setRequired(true),
        ),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  const temprole = new SlashCommandBuilder()
    .setName('temprole')
    .setDescription('Asigna un rol durante un tiempo limitado')
    .addUserOption((option) =>
      option.setName('miembro').setDescription('Miembro').setRequired(true),
    )
    .addRoleOption((option) => option.setName('rol').setDescription('Rol').setRequired(true))
    .addStringOption((option) =>
      option.setName('duracion').setDescription('Por ejemplo 1h o 2d').setRequired(true),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [autorole, timedrole, temprole];
}

export async function runRoleCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  const name = interaction.commandName;

  if (!['autorole', 'timedrole', 'temprole'].includes(name)) {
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

  if (name === 'autorole') {
    const sub = interaction.options.getSubcommand(true);

    if (sub === 'listar') {
      const roles = await listAutoroles(botId, recordId);
      await reply(
        interaction,
        roles.length === 0
          ? 'No hay autoroles configurados.'
          : `Autoroles: ${roles.map((id) => `<@&${id}>`).join(', ')}`,
      );
      return true;
    }

    const role = interaction.options.getRole('rol', true) as Role;

    if (sub === 'añadir') {
      await prisma.autorole.upsert({
        where: { guildId_roleId: { guildId: recordId, roleId: role.id } },
        update: {},
        create: { botId, guildId: recordId, roleId: role.id },
      });
      await reply(interaction, `Se añadió <@&${role.id}> como autorol.`);
      return true;
    }

    const removed = await prisma.autorole.deleteMany({
      where: { botId, guildId: recordId, roleId: role.id },
    });
    await reply(
      interaction,
      removed.count > 0 ? `Se quitó <@&${role.id}>.` : 'Ese rol no estaba configurado.',
    );
    return true;
  }

  if (name === 'timedrole') {
    const sub = interaction.options.getSubcommand(true);

    if (sub === 'listar') {
      const roles = await prisma.timedRole.findMany({
        where: { botId, guildId: recordId },
      });
      const text =
        roles.length === 0
          ? 'No hay roles programados.'
          : roles
              .map((entry) => `<@&${entry.roleId}> tras ${formatDuration(entry.delayS)}`)
              .join('\n');
      await reply(interaction, text);
      return true;
    }

    const role = interaction.options.getRole('rol', true) as Role;

    if (sub === 'añadir') {
      const parsed = parseDuration(interaction.options.getString('tiempo', true));
      if (!parsed.valid) {
        await reply(interaction, `Duración no válida: ${parsed.error}`);
        return true;
      }
      await prisma.timedRole.upsert({
        where: { guildId_roleId: { guildId: recordId, roleId: role.id } },
        update: { delayS: parsed.seconds },
        create: { botId, guildId: recordId, roleId: role.id, delayS: parsed.seconds },
      });
      await reply(
        interaction,
        `<@&${role.id}> se asignará tras ${formatDuration(parsed.seconds)}.`,
      );
      return true;
    }

    const removed = await prisma.timedRole.deleteMany({
      where: { botId, guildId: recordId, roleId: role.id },
    });
    await reply(
      interaction,
      removed.count > 0 ? 'Rol programado eliminado.' : 'Ese rol no estaba programado.',
    );
    return true;
  }

  if (name === 'temprole') {
    const user = interaction.options.getUser('miembro', true);
    const role = interaction.options.getRole('rol', true) as Role;
    const parsed = parseDuration(interaction.options.getString('duracion', true));

    if (!parsed.valid) {
      await reply(interaction, `Duración no válida: ${parsed.error}`);
      return true;
    }

    const member = await interaction.guild?.members.fetch(user.id).catch(() => null);
    if (!member) {
      await reply(interaction, 'No se encontró al miembro.');
      return true;
    }

    const result = await addRoles(member, [role.id]);
    if (result.failed.length > 0) {
      await reply(interaction, `No se pudo asignar el rol: ${result.failed[0]?.reason}`);
      return true;
    }

    await createTempRole({
      botId,
      guildRecordId: recordId,
      userId: user.id,
      roleId: role.id,
      durationS: parsed.seconds,
    });

    await reply(
      interaction,
      `<@&${role.id}> asignado a ${user.username} durante ${formatDuration(parsed.seconds)}.`,
    );
    return true;
  }

  return false;
}

export async function removeRoleFromMember(
  botId: string,
  guildDiscordId: string,
  userId: string,
  roleId: string,
  guildMembers: {
    fetch: (id: string) => Promise<{ roles: { cache: Map<string, unknown> } } | null>;
  },
): Promise<boolean> {
  const member = await guildMembers.fetch(userId).catch(() => null);
  if (!member) {
    return false;
  }

  const guild = await prisma.guild.findFirst({
    where: { botId, discordId: guildDiscordId },
    select: { id: true },
  });
  if (!guild) {
    return false;
  }

  const result = await removeRoles(member as never, [roleId]);
  return result.removed.length > 0;
}

export { scheduleTimedRoles };
