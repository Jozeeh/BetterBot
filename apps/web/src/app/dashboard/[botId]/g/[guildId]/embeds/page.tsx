import { prisma } from '@betterbot/db/client';
import { isModuleEnabled } from '@betterbot/db/modules';
import { isSnowflake, type SendableChannel } from '@betterbot/discord';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { loadGuildChannels } from '@/lib/discord/guild';
import { describeError } from '@/lib/discord/rest';
import { EmbedsManager, type EmbedTemplate } from './embeds-manager';
import { ModuleNotice } from '../module-notice';

export default async function EmbedsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [records, moduleEnabled, channelResult] = await Promise.all([
    prisma.embedMessage.findMany({
      where: { botId, guildId: guild.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        channelId: true,
        messageId: true,
        json: true,
        updatedAt: true,
      },
    }),
    isModuleEnabled(botId, guildId, 'embeds'),
    loadGuildChannels(botId, guildId)
      .then((channels) => ({ channels: channels.sendable, error: null }))
      .catch((error: unknown) => ({
        channels: [] as SendableChannel[],
        error: `${describeError(error, 'No se pudo cargar la lista de canales')}. Puedes escribir el ID del canal a mano.`,
      })),
  ]);

  // Las filas anteriores a las plantillas guardaban un ID provisional
  // («draft-…») hasta publicarse; solo los IDs reales se enlazan.
  const templates: EmbedTemplate[] = records.map((record) => ({
    id: record.id,
    embed: (record.json ?? {}) as Record<string, unknown>,
    lastChannelId: isSnowflake(record.channelId) ? record.channelId : null,
    lastMessageId:
      isSnowflake(record.channelId) && isSnowflake(record.messageId) ? record.messageId : null,
    updatedAt: record.updatedAt.toISOString(),
  }));

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Embeds</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Plantillas de embeds para {guild.name}. Guarda tantas como necesites y envíalas a
          cualquier canal cuando quieras, las veces que quieras. También puedes cargar un mensaje ya
          enviado por el bot para editarlo.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="embeds"
      />
      <EmbedsManager
        botId={botId}
        guildDiscordId={guildId}
        templates={templates}
        initialChannels={channelResult}
        moduleEnabled={moduleEnabled}
      />
    </main>
  );
}
