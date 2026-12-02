import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { LevelForm } from './level-form';
import { LevelCardManager, type CardRow } from './level-card-manager';
import { ModuleNotice } from '../module-notice';

export default async function LevelsPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [setting, rewards, totalUsers, cardRecords] = await Promise.all([
    prisma.moduleSetting.findUnique({
      where: { guildId_module: { guildId: guild.id, module: 'levels' } },
    }),
    prisma.levelReward.findMany({
      where: { botId, guildId: guild.id },
      orderBy: { level: 'asc' },
    }),
    prisma.levelUser.count({ where: { botId, guildId: guild.id } }),
    prisma.levelCard.findMany({
      where: { botId, guildId: guild.id },
      select: { id: true, userId: true, background: true, color: true, opacity: true },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
  ]);

  const config = (setting?.config ?? {}) as {
    xpMin?: number;
    xpMax?: number;
    channelId?: string | null;
  };

  const cards: CardRow[] = cardRecords;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Niveles</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Experiencia y recompensas de {guild.name}. Miembros con progreso: {totalUsers}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="levels"
      />
      <LevelForm
        botId={botId}
        guildDiscordId={guildId}
        initial={{
          enabled: setting?.enabled ?? false,
          xpMin: config.xpMin ?? 15,
          xpMax: config.xpMax ?? 25,
          channelId: config.channelId ?? '',
          rewards: rewards.map((reward) => ({ level: reward.level, roleId: reward.roleId })),
        }}
      />

      <LevelCardManager botId={botId} guildDiscordId={guildId} cards={cards} />
    </main>
  );
}
