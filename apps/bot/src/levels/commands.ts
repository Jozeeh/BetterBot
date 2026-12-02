import {
  AttachmentBuilder,
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { prisma } from '@betterbot/db/client';
import { renderLevelCard } from './card';

export const XP_PER_MESSAGE_MIN = 15;
export const XP_PER_MESSAGE_MAX = 25;

/** XP necesaria para pasar del nivel n al n+1. */
export function xpForNextLevel(level: number): number {
  return 5 * level * level + 50 * level + 100;
}

export function totalXpForLevel(level: number): number {
  return Math.floor((5 / 3) * level ** 3 + (55 / 2) * level ** 2 + (755 / 6) * level + 100);
}

export function levelFromXp(totalXp: number): { level: number; current: number; needed: number } {
  let level = 0;
  let remaining = totalXp;

  while (remaining >= xpForNextLevel(level) && level < 500) {
    remaining -= xpForNextLevel(level);
    level += 1;
  }

  return { level, current: remaining, needed: xpForNextLevel(level) };
}

export function randomXp(): number {
  return Math.floor(
    Math.random() * (XP_PER_MESSAGE_MAX - XP_PER_MESSAGE_MIN + 1) + XP_PER_MESSAGE_MIN,
  );
}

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

export function levelCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const rank = new SlashCommandBuilder()
    .setName('nivel')
    .setDescription('Muestra tu nivel en el servidor')
    .addUserOption((option) => option.setName('miembro').setDescription('Miembro'))
    .toJSON();

  const leaderboard = new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Muestra la tabla de niveles')
    .addIntegerOption((option) => option.setName('pagina').setDescription('Página').setMinValue(1))
    .toJSON();

  const level = new SlashCommandBuilder()
    .setName('level')
    .setDescription('Gestiona el sistema de niveles')
    .addSubcommand((sub) =>
      sub
        .setName('config')
        .setDescription('Muestra o cambia la configuración')
        .addStringOption((option) =>
          option
            .setName('ajuste')
            .setDescription('Ajuste a cambiar')
            .addChoices(
              { name: 'XP por mensaje mínimo', value: 'xpmin' },
              { name: 'XP por mensaje máximo', value: 'xpmax' },
              { name: 'Activar sistema', value: 'enabled' },
              { name: 'Canal de avisos', value: 'channel' },
            ),
        )
        .addIntegerOption((option) => option.setName('valor').setDescription('Valor numérico')),
    )
    .addSubcommand((sub) =>
      sub
        .setName('añadirxp')
        .setDescription('Añade experiencia a un miembro')
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro').setRequired(true),
        )
        .addIntegerOption((option) =>
          option.setName('xp').setDescription('Cantidad').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('reiniciar')
        .setDescription('Reinicia el progreso de un miembro')
        .addUserOption((option) =>
          option.setName('miembro').setDescription('Miembro').setRequired(true),
        ),
    )
    .setDefaultMemberPermissions(0n)
    .toJSON();

  return [rank, leaderboard, level];
}

interface LevelConfig {
  enabled: boolean;
  xpMin: number;
  xpMax: number;
  channelId?: string | null;
}

export async function loadLevelConfig(botId: string, guildRecordId: string): Promise<LevelConfig> {
  const setting = await prisma.moduleSetting.findUnique({
    where: { guildId_module: { guildId: guildRecordId, module: 'levels' } },
  });

  const config = (setting?.config ?? {}) as Partial<LevelConfig>;

  return {
    enabled: setting?.enabled ?? false,
    xpMin: Math.max(1, config.xpMin ?? XP_PER_MESSAGE_MIN),
    xpMax: Math.max(1, config.xpMax ?? XP_PER_MESSAGE_MAX),
    channelId: config.channelId ?? null,
  };
}

export async function runLevelCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<boolean> {
  const name = interaction.commandName;
  if (!['nivel', 'leaderboard', 'level'].includes(name)) {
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

  if (name === 'nivel') {
    const user = interaction.options.getUser('miembro') ?? interaction.user;
    const record = await prisma.levelUser.findUnique({
      where: { botId_guildId_userId: { botId, guildId: recordId, userId: user.id } },
    });

    const totalXp = Number(record?.xp ?? 0n);
    const progress = levelFromXp(totalXp);

    const rank = await prisma.levelUser.count({
      where: { botId, guildId: recordId, xp: { gt: BigInt(totalXp) } },
    });

    const member = await interaction.guild?.members.fetch(user.id).catch(() => null);

    // El estilo propio del miembro tiene prioridad sobre el del servidor.
    const [userCard, serverCard] = await Promise.all([
      prisma.levelCard.findFirst({
        where: { botId, guildId: recordId, userId: user.id },
        select: { background: true, color: true, accent: true, opacity: true },
      }),
      prisma.levelCard.findFirst({
        where: { botId, guildId: recordId, userId: null },
        select: { background: true, color: true, accent: true, opacity: true },
      }),
    ]);

    const card = await renderLevelCard({
      username: member?.displayName ?? user.username,
      avatarUrl: user.displayAvatarURL({ extension: 'png', size: 256 }),
      level: progress.level,
      current: progress.current,
      needed: progress.needed,
      rank: rank + 1,
      userCard,
      serverCard,
    });

    await interaction.reply({
      files: [new AttachmentBuilder(card, { name: 'rank.png' })],
    });
    return true;
  }

  if (name === 'leaderboard') {
    const page = Math.max(1, interaction.options.getInteger('pagina') ?? 1);
    const perPage = 10;

    const users = await prisma.levelUser.findMany({
      where: { botId, guildId: recordId },
      orderBy: { xp: 'desc' },
      skip: (page - 1) * perPage,
      take: perPage,
    });

    if (users.length === 0) {
      await reply(interaction, 'Todavía no hay datos de niveles.');
      return true;
    }

    const lines = users.map((entry, index) => {
      const position = (page - 1) * perPage + index + 1;
      const progress = levelFromXp(Number(entry.xp));
      return `**${position}.** <@${entry.userId}> — nivel ${progress.level} (${Number(entry.xp)} XP)`;
    });

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle('Tabla de niveles')
          .setDescription(lines.join('\n'))
          .setColor(0x5865f2)
          .setFooter({ text: `Página ${page}` }),
      ],
    });
    return true;
  }

  const sub = interaction.options.getSubcommand(true);

  if (sub === 'config') {
    const config = await loadLevelConfig(botId, recordId);
    const setting = interaction.options.getString('ajuste');

    if (!setting) {
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle('Configuración de niveles')
            .setColor(0x5865f2)
            .addFields(
              { name: 'Estado', value: config.enabled ? 'Activado' : 'Desactivado', inline: true },
              { name: 'XP mínimo', value: String(config.xpMin), inline: true },
              { name: 'XP máximo', value: String(config.xpMax), inline: true },
              {
                name: 'Canal de avisos',
                value: config.channelId ? `<#${config.channelId}>` : 'Sin configurar',
              },
            ),
        ],
        ephemeral: true,
      });
      return true;
    }

    const next = { ...config } as LevelConfig;

    if (setting === 'enabled') {
      next.enabled = true;
    } else if (setting === 'xpmin') {
      next.xpMin = Math.max(1, interaction.options.getInteger('valor') ?? config.xpMin);
    } else if (setting === 'xpmax') {
      next.xpMax = Math.max(next.xpMin, interaction.options.getInteger('valor') ?? config.xpMax);
    } else if (setting === 'channel') {
      next.channelId = interaction.channelId;
    }

    await prisma.moduleSetting.upsert({
      where: { guildId_module: { guildId: recordId, module: 'levels' } },
      update: { enabled: next.enabled, config: next as never },
      create: {
        botId,
        guildId: recordId,
        module: 'levels',
        enabled: next.enabled,
        config: next as never,
      },
    });

    await reply(interaction, 'Configuración de niveles actualizada.');
    return true;
  }

  if (sub === 'añadirxp') {
    const user = interaction.options.getUser('miembro', true);
    const amount = interaction.options.getInteger('xp', true);

    const record = await prisma.levelUser.upsert({
      where: { botId_guildId_userId: { botId, guildId: recordId, userId: user.id } },
      update: { xp: { increment: BigInt(amount) } },
      create: { botId, guildId: recordId, userId: user.id, xp: BigInt(amount) },
    });

    const progress = levelFromXp(Number(record.xp));
    await reply(
      interaction,
      `${user.username} ahora tiene ${Number(record.xp)} XP (nivel ${progress.level}).`,
    );
    return true;
  }

  const user = interaction.options.getUser('miembro', true);
  await prisma.levelUser.deleteMany({
    where: { botId, guildId: recordId, userId: user.id },
  });
  await reply(interaction, `Progreso de ${user.username} reiniciado.`);
  return true;
}
