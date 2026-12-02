import { redirect } from 'next/navigation';
import { Alert, Button } from '@betterbot/ui';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, readInstallState } from '@/lib/install/state';
import { maskConnectionString } from '@betterbot/core/database';
import { StepIndicator } from '../steps';
import { installAction } from './actions';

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

export default async function SummaryPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isInstalled()) {
    redirect('/login');
  }

  const params = await searchParams;
  const state = await readInstallState();

  if (!state) {
    redirect('/install');
  }
  if (!state.bot && state.step !== 'summary') {
    redirect('/install/bot');
  }

  const dict = await getDictionary(defaultLocale);
  const t = dict.install.summary;

  const rows = [
    {
      label: t.database,
      value: state.database
        ? `${state.database.provider} · ${maskConnectionString(state.database.url)}`
        : t.none,
    },
    { label: t.administrator, value: state.account?.email ?? t.none },
    {
      label: t.instance,
      value: state.instance ? `${state.instance.name} · ${state.instance.mode}` : t.none,
    },
    {
      label: t.bot,
      value: state.bot ? state.bot.name : t.none,
    },
  ];

  return (
    <div className="space-y-6">
      <StepIndicator
        steps={STEP_ORDER.map((key) => ({ key, label: dict.install.steps[key] }))}
        current={6}
      />
      <div className="rounded-lg border border-border-subtle bg-surface-raised px-6 py-6">
        <h1 className="text-lg font-semibold text-text-primary">{t.title}</h1>
        <p className="mt-1 mb-6 text-sm text-text-secondary">{t.description}</p>

        <dl className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 py-3">
              <dt className="text-sm text-text-secondary">{row.label}</dt>
              <dd className="max-w-[60%] truncate text-right font-mono text-xs text-text-primary">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>

        {params.error && (
          <div className="mt-4">
            <Alert variant="danger">{params.error}</Alert>
          </div>
        )}

        <form action={installAction} className="mt-6 flex justify-end">
          <Button type="submit" size="lg">
            {t.install}
          </Button>
        </form>
      </div>
    </div>
  );
}
