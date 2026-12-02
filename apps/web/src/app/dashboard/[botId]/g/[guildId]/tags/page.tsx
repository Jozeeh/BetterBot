import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { TagsManager, type TagEntry, type TriggerEntry } from './tags-manager';

export default async function TagsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [tags, triggers] = await Promise.all([
    prisma.tag.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, name: true, content: true, uses: true, modOnly: true, nsfw: true },
      orderBy: { name: 'asc' },
    }),
    prisma.trigger.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, pattern: true, type: true, response: true, channelId: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const tagEntries: TagEntry[] = tags;
  const triggerEntries: TriggerEntry[] = triggers;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Tags y triggers</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Comandos personalizados y respuestas automáticas de {guild.name}.
        </p>
      </header>
      <TagsManager
        botId={botId}
        guildDiscordId={guildId}
        tags={tagEntries}
        triggers={triggerEntries}
      />
    </main>
  );
}
