import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { SuggestionsManager, type SuggestionEntry } from './suggestions-manager';
import { ModuleNotice } from '../module-notice';

export default async function SuggestionsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [setting, records] = await Promise.all([
    prisma.moduleSetting.findUnique({
      where: { guildId_module: { guildId: guild.id, module: 'suggestions' } },
    }),
    prisma.suggestion.findMany({
      where: { botId, guildId: guild.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { votes: { select: { value: true } } },
    }),
  ]);

  const config = (setting?.config ?? {}) as {
    channelId?: string | null;
    moveChannelId?: string | null;
    limit?: number;
    anonymous?: boolean;
    dmAuthor?: boolean;
    editOriginal?: boolean;
  };

  const suggestions: SuggestionEntry[] = records.map((record) => ({
    id: record.id,
    number: record.number,
    content: record.content,
    status: record.status,
    authorId: record.authorId,
    votes: record.votes.filter((vote) => vote.value > 0).length,
    downvotes: record.votes.filter((vote) => vote.value < 0).length,
    createdAt: record.createdAt.toISOString(),
  }));

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Sugerencias</h1>
        <p className="mt-1 text-sm text-text-secondary">Buzón y decisiones de {guild.name}.</p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="suggestions"
      />
      <SuggestionsManager
        botId={botId}
        guildDiscordId={guildId}
        initial={{
          channelId: config.channelId ?? '',
          moveChannelId: config.moveChannelId ?? '',
          limit: config.limit ?? 5,
          anonymous: config.anonymous ?? false,
          dmAuthor: config.dmAuthor ?? true,
          editOriginal: config.editOriginal ?? true,
        }}
        suggestions={suggestions}
      />
    </main>
  );
}
