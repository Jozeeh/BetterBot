import { redirect } from 'next/navigation';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState, writeInstallState } from '@/lib/install/state';
import { StepIndicator } from '../steps';
import { InstanceForm } from './instance-form';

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

export default async function InstancePage() {
  if (await isInstalled()) {
    redirect('/install/locked');
  }

  const state = await readInstallState();
  if (!state) {
    redirect('/install');
  }
  if (!state.account) {
    redirect('/install/account');
  }

  const dict = await getDictionary(defaultLocale);
  const t = dict.install.instance;

  async function saveInstance(formData: FormData) {
    'use server';
    const current = await readInstallState();
    if (!current) {
      redirect('/install');
    }

    const mode = formData.get('mode') === 'scale' ? 'scale' : 'lite';
    const smtpHost = String(formData.get('smtpHost') ?? '').trim();

    await writeInstallState({
      ...current,
      instance: {
        name: String(formData.get('name') ?? 'BetterBot').trim(),
        url: String(formData.get('url') ?? '').trim(),
        timezone: String(formData.get('timezone') ?? 'UTC').trim(),
        mode,
        storage: formData.get('storage') === 's3' ? 's3' : 'local',
        smtp: smtpHost
          ? {
              host: smtpHost,
              port: Number.parseInt(String(formData.get('smtpPort') ?? '587'), 10),
              user: String(formData.get('smtpUser') ?? '').trim(),
              from: String(formData.get('smtpFrom') ?? '').trim(),
            }
          : undefined,
      },
      step: 'integrations',
      updatedAt: new Date().toISOString(),
    });
    redirect('/install/integrations');
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={3}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">{t.description}</p>
        <InstanceForm
          action={saveInstance}
          labels={{
            name: t.name,
            url: t.url,
            timezone: t.timezone,
            mode: t.mode,
            modeLite: t.modeLite,
            modeLiteDescription: t.modeLiteDescription,
            modeScale: t.modeScale,
            modeScaleDescription: t.modeScaleDescription,
            storage: t.storage,
            storageLocal: t.storageLocal,
            storageS3: t.storageS3,
            smtp: t.smtp,
            smtpHost: t.smtpHost,
            smtpPort: t.smtpPort,
            smtpUser: t.smtpUser,
            smtpPassword: t.smtpPassword,
            smtpFrom: t.smtpFrom,
          }}
        />
      </div>
    </div>
  );
}
