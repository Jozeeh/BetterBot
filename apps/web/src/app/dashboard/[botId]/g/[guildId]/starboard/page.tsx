import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { StarboardForm } from './starboard-form';

export default async function StarboardPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [config, posts] = await Promise.all([
    prisma.starboardConfig.findUnique({ where: { guildId: guild.id } }),
    prisma.starboardPost.count({ where: { botId, guildId: guild.id } }),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Starboard</h1>
        <p className="mt-1 text-sm text-text-secondary">Mensajes destacados de {guild.name}.</p>
      </header>
      <StarboardForm
        botId={botId}
        guildDiscordId={guildId}
        posts={posts}
        initial={{
          channelId: config?.channelId ?? '',
          emoji: config?.emoji ?? '⭐',
          threshold: config?.threshold ?? 3,
          nsfw: config?.nsfw ?? false,
          allowSelf: config?.allowSelf ?? false,
          autostar: config?.autostar ?? false,
          locked: config?.locked ?? false,
        }}
      />
    </main>
  );
}
