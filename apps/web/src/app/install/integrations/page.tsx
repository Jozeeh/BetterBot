import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { StepIndicator } from '../steps';
import { IntegrationsForm } from './integrations-form';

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

export default async function IntegrationsPage() {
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
  const t = dict.install.integrations;

  async function saveIntegrations(formData: FormData) {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }

    const twitchClientId = String(formData.get('twitchClientId') ?? '').trim();
    const youtubeApiKey = String(formData.get('youtubeApiKey') ?? '').trim();

    await writeInstallState({
      ...current,
      integrations: {
        twitch: twitchClientId.length > 0,
        youtube: youtubeApiKey.length > 0,
      },
      pendingSecrets: {
        ...current.pendingSecrets,
        ...(twitchClientId
          ? { twitchClientId, twitchClientSecret: String(formData.get('twitchClientSecret') ?? '') }
          : {}),
        ...(youtubeApiKey ? { youtubeApiKey } : {}),
      },
      step: 'bot',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/bot');
  }

  async function skipIntegrations() {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }
    await writeInstallState({
      ...current,
      step: 'bot',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/bot');
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={4}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">{t.description}</p>
        <IntegrationsForm
          action={saveIntegrations}
          skip={skipIntegrations}
          labels={{
            twitch: t.twitch,
            twitchClientId: t.twitchClientId,
            twitchClientSecret: t.twitchClientSecret,
            youtube: t.youtube,
            youtubeApiKey: t.youtubeApiKey,
            skip: t.skip,
          }}
        />
      </div>
    </div>
  );
}
