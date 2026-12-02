import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { UtilitiesManager } from './utilities-manager';
import { ModuleNotice } from '../module-notice';

export default async function UtilitiesPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [stickies, highlights] = await Promise.all([
    prisma.stickyMessage.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, channelId: true, content: true, durationS: true },
    }),
    prisma.highlight.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, userId: true, word: true, mode: true },
    }),
  ]);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Utilidades</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Mensajes fijados y destacados de {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="utilities"
      />
      <UtilitiesManager
        botId={botId}
        guildDiscordId={guildId}
        stickies={stickies}
        highlights={highlights}
      />
    </main>
  );
}
