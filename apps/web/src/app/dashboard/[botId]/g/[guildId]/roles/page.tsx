import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { AutorolesManager } from './autoroles-manager';
import { ModuleNotice } from '../module-notice';

export default async function RolesPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [autoroles, timedroles] = await Promise.all([
    prisma.autorole.findMany({
      where: { botId, guildId: guild.id },
      select: { roleId: true },
    }),
    prisma.timedRole.findMany({
      where: { botId, guildId: guild.id },
      select: { roleId: true, delayS: true },
    }),
  ]);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Roles</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Autoroles y roles programados para {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="roles"
      />
      <AutorolesManager
        botId={botId}
        guildDiscordId={guildId}
        autoroles={autoroles}
        timedroles={timedroles}
      />
    </main>
  );
}
