import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { AutopurgeManager, type AutopurgeEntry } from './autopurge-manager';
import { ModuleNotice } from '../module-notice';

export default async function AutoPurgePage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const records = await prisma.autopurgeChannel.findMany({
    where: { botId, guildId: guild.id },
    orderBy: { createdAt: 'asc' },
  });

  const entries: AutopurgeEntry[] = records.map((record) => ({
    id: record.id,
    channelId: record.channelId,
    messageType: record.messageType,
    intervalS: record.intervalS,
    keepLast: record.keepLast,
    enabled: record.enabled,
  }));

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Auto-purge</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Elimina mensajes automáticamente en los canales indicados de {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="auto-purge"
      />
      <AutopurgeManager botId={botId} guildDiscordId={guildId} entries={entries} />
    </main>
  );
}
