import { redirect } from 'next/navigation';
import { prisma } from '@betterbot/db/client';
import { getSessionUser } from '@/lib/auth/session';
import { encryptSecret } from '@/lib/crypto/secrets';
import { validateBotToken } from '@/app/install/bot/actions';
import { NewBotForm } from './new-bot-form';

export default async function NewBotPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  async function createBot(formData: FormData) {
    'use server';
    const session = await getSessionUser();
    if (!session) {
      redirect('/login');
    }

    const name = String(formData.get('name') ?? '').trim();
    const token = String(formData.get('token') ?? '').trim();
    const appId = String(formData.get('appId') ?? '').trim();
    const publicKey = String(formData.get('publicKey') ?? '').trim();

    if (!name || !token || !appId) {
      redirect('/dashboard/bots/new?error=missing');
    }

    const validation = await validateBotToken({ token, appId });
    if (!validation.ok) {
      redirect('/dashboard/bots/new?error=invalid');
    }

    const existing = await prisma.bot.findUnique({ where: { discordAppId: appId } });
    if (existing) {
      redirect('/dashboard/bots/new?error=exists');
    }

    const appKey = process.env.APP_KEY ?? '';
    if (!appKey) {
      redirect('/dashboard/bots/new?error=key');
    }

    const bot = await prisma.bot.create({
      data: {
        ownerId: session.id,
        name,
        discordAppId: appId,
        tokenEnc: encryptSecret(token, appKey),
        publicKey: publicKey || null,
        avatarUrl: validation.avatarUrl ?? null,
        status: 'pending',
      },
    });

    await prisma.auditLog.create({
      data: {
        botId: bot.id,
        userId: session.id,
        action: 'bot.create',
        target: bot.id,
        after: { name: bot.name, discordAppId: bot.discordAppId },
      },
    });

    redirect(`/dashboard/${bot.id}`);
  }

  return (
    <main className="mx-auto w-full max-w-xl px-6 py-10">
      <h1 className="mb-1 text-xl font-semibold text-text-primary">Añadir bot</h1>
      <p className="mb-6 text-sm text-text-secondary">
        Conecta una aplicación de Discord. Puedes añadir tantas como necesites.
      </p>
      <div className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <NewBotForm action={createBot} validate={validateBotToken} />
      </div>
    </main>
  );
}
