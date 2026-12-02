import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { TagsManager, type TagEntry, type TriggerEntry } from './tags-manager';
import { TagAliasesManager, type AliasRow } from './tag-aliases-manager';
import { TagSharingManager, type ShareRow } from './tag-sharing-manager';
import { ModuleNotice } from '../module-notice';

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
      select: {
        id: true,
        name: true,
        content: true,
        uses: true,
        modOnly: true,
        nsfw: true,
        shared: true,
        publicId: true,
        aliases: { select: { id: true, name: true } },
      },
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

  const aliases: AliasRow[] = tags.flatMap((tag) =>
    tag.aliases.map((alias) => ({ id: alias.id, name: alias.name, tagName: tag.name })),
  );

  const shareRows: ShareRow[] = tags.map((tag) => ({
    name: tag.name,
    shared: tag.shared,
    publicId: tag.publicId,
    nsfw: tag.nsfw,
  }));

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-6 py-10">
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Tags y triggers</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Comandos personalizados y respuestas automáticas de {guild.name}.
        </p>
      </header>
      <ModuleNotice botId={botId} guildDiscordId={guildId} guildRecordId={guild.id} module="tags" />

      <TagsManager
        botId={botId}
        guildDiscordId={guildId}
        tags={tagEntries}
        triggers={triggerEntries}
      />

      <TagAliasesManager
        botId={botId}
        guildDiscordId={guildId}
        tagNames={tags.map((tag) => tag.name)}
        aliases={aliases}
      />

      <TagSharingManager botId={botId} guildDiscordId={guildId} tags={shareRows} />
    </main>
  );
}
