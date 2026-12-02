import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { RanksManager, type RankRow } from './ranks-manager';
import { ModuleNotice } from '../module-notice';

export default async function RanksPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const ranks = await prisma.rank.findMany({
    where: { botId, guildId: guild.id },
    orderBy: { position: 'desc' },
    select: { id: true, name: true, roleId: true, position: true },
  });

  const rows: RankRow[] = ranks;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Rangos</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Rangos de {guild.name}. El más alto reemplaza a los inferiores al asignarse.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="ranks"
      />
      <RanksManager botId={botId} guildDiscordId={guildId} ranks={rows} />
    </main>
  );
}
