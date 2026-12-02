import Link from 'next/link';
import { Badge } from '@betterbot/ui';
import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { tallyVotes } from '@betterbot/discord';
import { ModuleNotice } from '../module-notice';

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(value);
}

export default async function PollsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const polls = await prisma.poll.findMany({
    where: { botId, guildId: guild.id },
    orderBy: { createdAt: 'desc' },
    take: 25,
    include: {
      options: { orderBy: { position: 'asc' } },
      votes: { select: { optionId: true, userId: true } },
    },
  });

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Encuestas</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Resultados reales de las encuestas de {guild.name}.
          </p>
        </div>
        <Link
          href={`/dashboard/${botId}/g/${guildId}`}
          className="inline-flex h-9 shrink-0 items-center rounded-md border border-border-strong px-3 text-sm text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary"
        >
          Volver
        </Link>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="polls"
      />

      {polls.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong px-4 py-12 text-center text-sm text-text-secondary">
          No hay encuestas registradas.
        </p>
      ) : (
        <ul className="space-y-4">
          {polls.map((poll) => {
            const tally = tallyVotes(poll.options, poll.votes, poll.multi);
            const total = tally.reduce((sum, entry) => sum + entry.votes, 0);

            return (
              <li
                key={poll.id}
                className="rounded-lg border border-border-subtle bg-surface-raised p-4"
              >
                <div className="mb-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text-primary">{poll.question}</p>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {formatDate(poll.createdAt)} · {total} votos ·{' '}
                      {poll.multi ? 'voto múltiple' : 'voto único'}
                    </p>
                  </div>
                  <Badge tone={poll.closedAt ? 'neutral' : 'success'}>
                    {poll.closedAt ? 'Cerrada' : 'Abierta'}
                  </Badge>
                </div>

                <ul className="space-y-2">
                  {tally.map((entry) => (
                    <li key={entry.optionId}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-text-primary">{entry.label}</span>
                        <span className="text-text-muted">
                          {entry.votes} · {entry.percentage}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-overlay">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${entry.percentage}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
