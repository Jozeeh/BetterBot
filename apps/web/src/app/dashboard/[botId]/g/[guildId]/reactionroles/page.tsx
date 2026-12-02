import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { ReactionRolesManager, type ReactionMessageEntry } from './reactionroles-manager';
import { ModuleNotice } from '../module-notice';

export default async function ReactionRolesPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const records = await prisma.reactionRoleMessage.findMany({
    where: { botId, guildId: guild.id },
    include: { pairs: { orderBy: { position: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });

  const messages: ReactionMessageEntry[] = records.map((record) => ({
    id: record.id,
    channelId: record.channelId,
    type: record.type,
    title: record.title,
    published: record.messageId !== null,
    pairs: record.pairs.map((pair) => ({ emoji: pair.emoji, roleId: pair.roleId })),
  }));

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Reaction roles</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Mensajes de autoroles por reacción para {guild.name}. El bot publica cada mensaje nuevo en
          su canal en menos de un minuto y añade las reacciones.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="reactionroles"
      />
      <ReactionRolesManager botId={botId} guildDiscordId={guildId} messages={messages} />
    </main>
  );
}
