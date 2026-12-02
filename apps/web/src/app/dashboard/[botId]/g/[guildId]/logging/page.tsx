import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { LOG_EVENTS } from './events-meta';
import { LogForm } from './log-form';
import { ModuleNotice } from '../module-notice';

export default async function LoggingPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const config = await prisma.logConfig.findUnique({ where: { guildId: guild.id } });

  const activeEvents = config
    ? Object.entries(LOG_EVENTS)
        .filter(([, bit]) => (config.eventMask & bit) !== 0)
        .map(([key]) => key)
    : [];

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Registros</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Eventos que se publican en los canales de {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="logging"
      />
      <LogForm
        botId={botId}
        guildDiscordId={guildId}
        initial={{
          channelId: config?.channelId ?? '',
          messageChannelId: config?.messageChannelId ?? '',
          memberChannelId: config?.memberChannelId ?? '',
          joinChannelId: config?.joinChannelId ?? '',
          serverChannelId: config?.serverChannelId ?? '',
          voiceChannelId: config?.voiceChannelId ?? '',
          events: activeEvents,
        }}
      />
    </main>
  );
}
