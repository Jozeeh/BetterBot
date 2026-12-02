import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { VoiceBirthdayManager } from './voicelink-manager';
import { ModuleNotice } from '../module-notice';

export default async function VoiceLinkPage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const [voiceLinks, birthdays] = await Promise.all([
    prisma.voiceLink.findMany({
      where: { botId, guildId: guild.id },
      select: { channelId: true, roleId: true },
    }),
    prisma.birthday.findMany({
      where: { botId, guildId: guild.id },
      select: { userId: true, day: true, month: true },
      orderBy: [{ month: 'asc' }, { day: 'asc' }],
    }),
  ]);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Voz y cumpleaños</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Roles por canal de voz y aniversarios de {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="voicelink"
      />
      <VoiceBirthdayManager
        botId={botId}
        guildDiscordId={guildId}
        voiceLinks={voiceLinks}
        birthdays={birthdays}
      />
    </main>
  );
}
