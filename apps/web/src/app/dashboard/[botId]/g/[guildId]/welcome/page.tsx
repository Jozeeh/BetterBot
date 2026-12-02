import { prisma } from '@betterbot/db/client';
import { requireGuildAccess } from '@/lib/auth/bot-access';
import { GreetingForm } from './greeting-form';
import { ModuleNotice } from '../module-notice';

export default async function WelcomePage({
  params,
}: {
  params: Promise<{ botId: string; guildId: string }>;
}) {
  const { botId, guildId } = await params;
  const { guild } = await requireGuildAccess(botId, guildId);

  const config = await prisma.greetingConfig.findUnique({ where: { guildId: guild.id } });

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Bienvenidas</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Mensajes de entrada, salida y baneo de {guild.name}.
        </p>
      </header>
      <ModuleNotice
        botId={botId}
        guildDiscordId={guildId}
        guildRecordId={guild.id}
        module="welcome"
      />
      <GreetingForm
        botId={botId}
        guildDiscordId={guildId}
        initial={{
          welcomeChannel: config?.welcomeChannel ?? '',
          welcomeMessage: config?.welcomeMessage ?? '',
          farewellChannel: config?.farewellChannel ?? '',
          farewellMessage: config?.farewellMessage ?? '',
          banMessage: config?.banMessage ?? '',
          joinDm: config?.joinDm ?? '',
          dmEnabled: config?.dmEnabled ?? false,
        }}
      />
    </main>
  );
}
