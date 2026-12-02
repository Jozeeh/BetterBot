import { redirect } from 'next/navigation';
import { Alert } from '@betterbot/ui';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { isInstalled, installLockPath } from '@/lib/install/state';

export const dynamic = 'force-dynamic';

export default async function LockedPage() {
  if (!(await isInstalled())) {
    redirect('/install');
  }

  const dict = await getDictionary(defaultLocale);

  return (
    <div className="space-y-6">
      <Alert variant="warning">{dict.install.locked}</Alert>
      <div className="rounded-lg border border-border-subtle bg-surface-raised p-6">
        <p className="text-sm text-text-secondary">{dict.install.lockedDescription}</p>
        <p className="mt-4 font-mono text-xs text-text-muted">{installLockPath()}</p>
      </div>
      <a
        href="/login"
        className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        {dict.install.summary.goToLogin}
      </a>
    </div>
  );
}
