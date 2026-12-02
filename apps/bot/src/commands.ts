import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import { commands, getCommand } from '@betterbot/discord';
import { prisma } from '@betterbot/db/client';
import { moderationCommands, runModerationCommand } from './moderation/commands';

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
    .filter(Boolean);

  await interaction.reply({
    content: ['**Comandos disponibles**', ...lines].join('\n'),
    ephemeral: true,
  });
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
  const builder = new SlashCommandBuilder()
    .setName(name)
    .setDescription(definition?.description ?? 'Comando de BetterBot');

  if (definition?.requiresPermission === 'ManageGuild') {
    builder.setDefaultMemberPermissions(0n);
  }

  return builder.toJSON();
}

const handlers: Record<string, Handler> = {
  ping: { data: buildCommand('ping'), execute: ping },
  help: { data: buildCommand('help'), execute: help },
  config: { data: buildCommand('config'), execute: config },
};

/**
 * Registra en Discord únicamente los comandos marcados como implementados.
 * Los comandos de moderación se generan con sus propias opciones.
 */
export function registeredCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  const moderation = moderationCommands();
  const moderationNames = new Set(moderation.map((command) => command.name));

  const basic = commands
    .filter((command) => command.implemented && !moderationNames.has(command.name))
    .map((command) => {
      const handler = handlers[command.name];
      if (!handler) {
        throw new Error(
          `El comando ${command.name} está marcado como implementado pero no tiene manejador`,
        );
      }
      return handler.data;
    });

  return [...basic, ...moderation];
}

export async function runCommand(
  botId: string,
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (await runModerationCommand(botId, interaction)) {
    return;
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
