import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { StepIndicator } from '../steps';
import { BotForm } from './bot-form';
import { validateBotToken } from './actions';

export const dynamic = 'force-dynamic';

const STEP_ORDER = [
  'language',
  'database',
  'account',
  'instance',
  'integrations',
  'bot',
  'summary',
] as const;

export default async function BotPage() {
  if (await isInstalled()) {
    redirect('/install/locked');
  }

  const state = await readInstallState();
  if (!state) {
    redirect('/install');
  }
  if (!state.instance) {
    redirect('/install/instance');
  }

  const dict = await getDictionary(defaultLocale);
  const t = dict.install.bot;

  async function saveBot(formData: FormData) {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }

    const token = String(formData.get('token') ?? '').trim();
    const appId = String(formData.get('appId') ?? '').trim();

    await writeInstallState({
      ...current,
      bot: token && appId ? { name: appId, appId } : undefined,
      pendingSecrets: {
        ...current.pendingSecrets,
        ...(token ? { botToken: token } : {}),
        ...(formData.get('publicKey')
          ? { botPublicKey: String(formData.get('publicKey')) }
          : {}),
        ...(formData.get('clientSecret')
          ? { botClientSecret: String(formData.get('clientSecret')) }
          : {}),
      },
      step: 'summary',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/summary');
  }

  async function skipBot() {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }
    await writeInstallState({
      ...current,
      bot: undefined,
      step: 'summary',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/summary');
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={5}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">{t.description}</p>
        <BotForm
          action={saveBot}
          skip={skipBot}
          validate={validateBotToken}
          labels={{
            token: t.token,
            tokenHint: t.tokenHint,
            appId: t.appId,
            publicKey: t.publicKey,
            clientSecret: t.clientSecret,
            validate: t.validate,
            validating: t.validating,
            valid: t.valid,
            invalid: t.invalid,
            invite: t.invite,
            skip: t.skip,
          }}
        />
      </div>
    </div>
  );
}
