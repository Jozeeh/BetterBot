import Link from 'next/link';
import { Badge } from '@betterbot/ui';
import { commandsByCategory } from '@betterbot/discord';
import { requireBotAccess } from '@/lib/auth/bot-access';

const CATEGORY_LABELS: Record<string, string> = {
  config: 'Configuración',
  moderation: 'Moderación',
  automod: 'Automod',
  roles: 'Roles',
  content: 'Contenido',
  community: 'Comunidad',
  utilities: 'Utilidades',
  levels: 'Niveles',
  feeds: 'Fuentes',
  games: 'Juegos',
  info: 'Información',
};

export default async function CommandsPage({ params }: { params: Promise<{ botId: string }> }) {
  const { botId } = await params;
  const { bot } = await requireBotAccess(botId);

  const grouped = commandsByCategory();
  const total = [...grouped.values()].reduce((sum, list) => sum + list.length, 0);
  const implemented = [...grouped.values()]
    .flat()
    .filter((command) => command.implemented).length;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <nav className="mb-6 text-sm text-text-muted">
        <Link href="/dashboard" className="hover:text-text-primary">
          Bots
        </Link>
        <span className="mx-2">/</span>
        <Link href={`/dashboard/${botId}`} className="hover:text-text-primary">
          {bot.name}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-text-secondary">Comandos</span>
      </nav>

      <header className="mb-8">
        <h1 className="text-xl font-semibold text-text-primary">Comandos</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {implemented} de {total} comandos disponibles en esta versión.
        </p>
      </header>

      <div className="space-y-8">
        {[...grouped.entries()].map(([category, list]) => (
          <section key={category}>
            <h2 className="mb-2 text-sm font-medium text-text-primary">
              {CATEGORY_LABELS[category] ?? category}
            </h2>
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-raised">
              {list.map((command) => (
                <li
                  key={command.name}
                  className="flex items-start justify-between gap-4 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm text-text-primary">/{command.name}</p>
                    <p className="mt-0.5 text-xs text-text-secondary">{command.description}</p>
                  </div>
                  <Badge tone={command.implemented ? 'success' : 'neutral'}>
                    {command.implemented ? 'Disponible' : 'Pendiente'}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
