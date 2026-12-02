import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { EmbedsManager, type SavedEmbed } from './embeds-manager';
import { ModuleNotice } from '../module-notice';

interface StoredEmbed {
  title?: string;
  description?: string;
}

export default async function EmbedsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const records = await prisma.embedMessage.findMany({
    where: { botId, guildId: guild.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      channelId: true,
      messageId: true,
      hidden: true,
      json: true,
      createdAt: true,
    },
  });

  const saved: SavedEmbed[] = records.map((record) => {
    const json = (record.json ?? {}) as StoredEmbed;
    return {
      id: record.id,
      channelId: record.channelId,
      hidden: record.hidden,
      published: !record.messageId.startsWith('draft-'),
      preview: json.title ?? json.description ?? '(sin texto)',
      createdAt: record.createdAt.toISOString(),
    };
  });

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Embeds</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Constructor visual y JSON crudo para los mensajes de {guild.name}. Los embeds guardados se
          publican en su canal en menos de un minuto; los retenidos se conservan como borrador.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="embeds"
      />
      <EmbedsManager botId={botId} guildDiscordId={guildId} saved={saved} />
    </main>
  );
}
