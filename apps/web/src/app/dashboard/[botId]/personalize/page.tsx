import { prisma } from '@betterbot/db/client';
import { requireBotAccess } from '@/lib/auth/bot-access';
import { PersonalizeForm } from './personalize-form';

export default async function PersonalizePage({ params }: { params: Promise<{ botId: string }> }) {
  const { botId } = await params;
  const { bot } = await requireBotAccess(botId);

  const record = await prisma.bot.findUnique({
    where: { id: botId },
    select: { name: true, description: true, avatarUrl: true, bannerUrl: true },
  });

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-text-primary">Personalización</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Identidad visual de {record?.name ?? bot.name}.
        </p>
      </header>
      <PersonalizeForm
        botId={botId}
        initial={{
          name: record?.name ?? bot.name,
          description: record?.description ?? '',
          avatarUrl: record?.avatarUrl ?? '',
          bannerUrl: record?.bannerUrl ?? '',
        }}
      />
    </main>
  );
}
