import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { commands, getCommand } from '@betterbot/discord';
import { prisma } from '@betterbot/db/client';
import { moderationCommands, runModerationCommand } from './moderation/commands';
import { roleCommands, runRoleCommand } from './roles/commands';
import { rankCommands, bulkRoleCommands, runRankCommand } from './roles/rank-commands';
import { contentCommands, runContentCommand } from './content/commands';
import { prefixCommands, runPrefixCommand } from './content/prefix';
import { communityCommands, runCommunityCommand } from './community/commands';
import { logCommands, runLogCommand } from './logging/commands';
import { levelCommands, runLevelCommand } from './levels/commands';
import { infoCommands, runInfoCommand } from './info/commands';
import { voiceLinkCommands, runVoiceLinkCommand } from './utilities/voicelink-commands';
import { ensureCommandModule } from './modules';

interface Handler {
  data: RESTPostAPIChatInputApplicationCommandsJSONBody;
  execute: (botId: string, interaction: ChatInputCommandInteraction) => Promise<void>;
}

async function ping(_botId: string, interaction: ChatInputCommandInteraction): Promise<void> {
  const latency = Math.max(0, interaction.client.ws.ping ?? 0);
  await interaction.reply({
    content: `Latencia del gateway: ${latency} ms`,
    ephemeral: true,
  });
}

async function help(_botId: string, interaction: ChatInputCommandInteraction): Promise<void> {
  const names = commands.filter((command) => command.implemented).map((command) => command.name);
  const lines = names
    .map((name) => {
      const definition = getCommand(name);
      return definition ? `\`/${definition.name}\` — ${definition.description}` : null;
    })
    .filter((line): line is string => line !== null);

  const chunks: string[] = [];
  let current = '**Comandos disponibles**';

  for (const line of lines) {
    if (current.length + line.length > 1900) {
      chunks.push(current);
      current = '';
    }
    current += `\n${line}`;
  }
  if (current.length > 0) {
    chunks.push(current);
  }

  await interaction.reply({ content: chunks[0] ?? 'Sin comandos', ephemeral: true });

  for (const chunk of chunks.slice(1)) {
    await interaction.followUp({ content: chunk, ephemeral: true });
  }
}

async function config(botId: string, interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId;
  if (!guildId) {
    await interaction.reply({ content: 'Solo disponible en servidores.', ephemeral: true });
    return;
  }

  const guild = await prisma.guild.findFirst({
    where: { botId, discordId: guildId },
    include: { guildConfig: true },
  });

  if (!guild) {
    await interaction.reply({
      content: 'Este servidor todavía no está registrado.',
      ephemeral: true,
    });
    return;
  }

  const prefixes: string[] = guild.guildConfig ? JSON.parse(guild.guildConfig.prefixes) : [];
  const enabledModules = await prisma.moduleSetting.count({
    where: { guildId: guild.id, enabled: true },
  });

  await interaction.reply({
    embeds: [
      {
        title: 'Configuración del servidor',
        color: 0x5865f2,
        fields: [
          {
            name: 'Prefijos',
            value: prefixes.length ? prefixes.join(', ') : 'Ninguno',
            inline: true,
          },
          { name: 'Módulos activos', value: String(enabledModules), inline: true },
          { name: 'Idioma', value: guild.guildConfig?.locale ?? 'Heredado', inline: true },
        ],
      },
    ],
    ephemeral: true,
  });
}

function buildCommand(name: string): RESTPostAPIChatInputApplicationCommandsJSONBody {
  const definition = getCommand(name);
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(definition?.description ?? 'Comando de BetterBot')
    .toJSON();
}

const handlers: Record<string, Handler> = {
  ping: { data: buildCommand('ping'), execute: ping },
  help: { data: buildCommand('help'), execute: help },
  config: { data: buildCommand('config'), execute: config },
};

const moduleCommands: Array<() => RESTPostAPIChatInputApplicationCommandsJSONBody[]> = [
  moderationCommands,
  roleCommands,
  rankCommands,
  bulkRoleCommands,
  contentCommands,
  prefixCommands,
  communityCommands,
  logCommands,
  levelCommands,
  infoCommands,
  voiceLinkCommands,
];

const runners: Array<
  (botId: string, interaction: ChatInputCommandInteraction) => Promise<boolean>
> = [
  runModerationCommand,
  runRoleCommand,
  runRankCommand,
  runContentCommand,
  runPrefixCommand,
  runCommunityCommand,
  runLogCommand,
  runLevelCommand,
  runInfoCommand,
  runVoiceLinkCommand,
];

/**
 * Registra en Discord únicamente los comandos marcados como implementados.
 */
export function registeredCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const dynamic = moduleCommands.flatMap((factory) => factory());
  const dynamicNames = new Set(dynamic.map((command) => command.name));

  // `rank` lo genera el módulo de rangos, no el catálogo estático.
  const skipStatic = new Set([...dynamicNames, 'rank']);

  const basic = commands
    .filter((command) => command.implemented && !skipStatic.has(command.name))
    .map((command) => {
      const handler = handlers[command.name];
      if (!handler) {
        throw new Error(
          `El comando ${command.name} está marcado como implementado pero no tiene manejador`,
        );
      }
      return handler.data;
    });

  return [...basic, ...dynamic];
}

export async function runCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  // Un comando de un módulo desactivado responde con un aviso y no se ejecuta.
  if (!(await ensureCommandModule(botId, interaction))) {
    return;
  }

  for (const runner of runners) {
    if (await runner(botId, interaction)) {
      return;
    }
  }

  const handler = handlers[interaction.commandName];
  if (!handler) {
    await interaction.reply({
      content: 'Ese comando todavía no está disponible.',
      ephemeral: true,
    });
    return;
  }

  await handler.execute(botId, interaction);
}
