import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { FeedsManager } from './feeds-manager';
import { ModuleNotice } from '../module-notice';

export default async function FeedsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [feeds, autofeeds] = await Promise.all([
    prisma.feed.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, name: true, roleId: true, channelId: true },
    }),
    prisma.autofeed.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, type: true, source: true, channelId: true },
    }),
  ]);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Feeds</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Anuncios con mención de rol y fuentes automáticas de {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="feeds"
      />
      <FeedsManager botId={botId} guildDiscordId={guildId} feeds={feeds} autofeeds={autofeeds} />
    </main>
  );
}
