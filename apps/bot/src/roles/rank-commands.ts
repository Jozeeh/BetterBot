import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type Role,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { assignRank, bulkRoleChange, listRanks, memberRank, registerRankSelfRole } from './ranks';

async function guildRecord(botId: string, discordId: string) {
  return prisma.guild.findFirst({ where: { botId, discordId }, select: { id: true } });
}

async function reply(interaction: ChatInputCommandInteraction, content: string): Promise<void> {
  await interaction.reply({ content, ephemeral: true });
}

export function rankCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const rank = new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Gestiona los rangos del servidor')
    .addSubcommand((sub) =>
      sub
        .setName('ver')
        .setDescription('Muestra el rango de un miembro')
        .addUserOption((option) => option.setName('miembro').setDescription('Miembro')),
    )
    .addSubcommand((sub) => sub.setName('listar').setDescription('Muestra los rangos definidos'))
    .addSubcommand((sub) =>
      sub
        .setName('asignar')
        .setDescription('Asigna un rango a un miembro')
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro').setRequired(true),
        )
        .addStringOption((option) =>
          option.setName('rango').setDescription('Nombre del rango').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('registrar')
        .setDescription('Registra un rol como rango')
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a registrar').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('quitar')
        .setDescription('Elimina un rango')
        .addStringOption((option) =>
          option.setName('nombre').setDescription('Nombre del rango').setRequired(true),
        ),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [rank];
}

export function bulkRoleCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const bulk = new SlashCommandBuilder()
    .setName('roles')
    .setDescription('Gestión masiva de roles')
    .addSubcommand((sub) =>
      sub
        .setName('añadir')
        .setDescription('Añade un rol a un grupo de miembros')
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a añadir').setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName('objetivo')
            .setDescription('A quién aplicarlo')
            .setRequired(true)
            .addChoices(
              { name: 'Todos', value: 'all' },
              { name: 'Solo personas', value: 'humans' },
              { name: 'Solo bots', value: 'bots' },
              { name: 'Quienes tienen un rol', value: 'in' },
            ),
        )
        .addRoleOption((option) =>
          option.setName('requerido').setDescription('Rol requerido con el objetivo "in"'),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('quitar')
        .setDescription('Quita un rol a un grupo de miembros')
        .addRoleOption((option) =>
          option.setName('rol').setDescription('Rol a quitar').setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName('objetivo')
            .setDescription('A quién aplicarlo')
            .setRequired(true)
            .addChoices(
              { name: 'Todos', value: 'all' },
              { name: 'Solo personas', value: 'humans' },
              { name: 'Solo bots', value: 'bots' },
              { name: 'Quienes tienen un rol', value: 'in' },
            ),
        )
        .addRoleOption((option) =>
          option.setName('requerido').setDescription('Rol requerido con el objetivo "in"'),
        ),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [bulk];
}

export async function runRankCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  if (interaction.commandName !== 'rank' && interaction.commandName !== 'roles') {
    return false;
  }

  if (!interaction.guildId || !interaction.guild) {
    await reply(interaction, 'Este comando solo funciona en servidores.');
    return true;
  }

  const guild = await guildRecord(botId, interaction.guildId);
  if (!guild) {
    await reply(interaction, 'Este servidor todavía no está registrado.');
    return true;
  }

  if (interaction.commandName === 'roles') {
    const sub = interaction.options.getSubcommand(true);
    const role = interaction.options.getRole('rol', true) as Role;
    const target = interaction.options.getString('objetivo', true) as
      | 'all'
      | 'humans'
      | 'bots'
      | 'in';
    const required = interaction.options.getRole('requerido') as Role | null;

    if (target === 'in' && !required) {
      await reply(interaction, 'Debes indicar el rol requerido para ese objetivo.');
      return true;
    }

    await interaction.deferReply({ ephemeral: true });

    const result = await bulkRoleChange(interaction.guild, {
      roleId: role.id,
      target,
      operation: sub === 'añadir' ? 'add' : 'remove',
      requiredRoleId: required?.id,
    });

    await interaction.editReply(result.message);
    return true;
  }

  const sub = interaction.options.getSubcommand(true);

  if (sub === 'listar') {
    const ranks = await listRanks(botId, guild.id);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle('Rangos')
          .setColor(0x5865f2)
          .setDescription(
            ranks.length === 0
              ? 'No hay rangos configurados.'
              : ranks
                  .map((entry) => `${entry.position}. ${entry.name} — <@&${entry.roleId}>`)
                  .join('\n'),
          ),
      ],
      ephemeral: true,
    });
    return true;
  }

  if (sub === 'registrar') {
    const role = interaction.options.getRole('rol', true) as Role;
    const result = await registerRankSelfRole(botId, guild.id, role);
    await reply(interaction, result.message);
    return true;
  }

  if (sub === 'quitar') {
    const name = interaction.options.getString('nombre', true).toLowerCase();
    const removed = await prisma.rank.deleteMany({
      where: { botId, guildId: guild.id, name },
    });
    await reply(
      interaction,
      removed.count > 0 ? `Rango \`${name}\` eliminado.` : 'Ese rango no existe.',
    );
    return true;
  }

  const user = interaction.options.getUser('miembro') ?? interaction.user;
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);

  if (!member) {
    await reply(interaction, 'No se encontró al miembro.');
    return true;
  }

  if (sub === 'asignar') {
    const rankName = interaction.options.getString('rango', true);
    const result = await assignRank(botId, guild.id, interaction.guild, member, rankName);
    await reply(interaction, result.message);
    return true;
  }

  const rank = await memberRank(botId, guild.id, member);
  await reply(
    interaction,
    rank
      ? `${user.username} tiene el rango **${rank.name}** (<@&${rank.roleId}>).`
      : `${user.username} no tiene ningún rango.`,
  );
  return true;
}
