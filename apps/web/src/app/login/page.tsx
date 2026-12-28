import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { Alert, Button, Input } from '@betterbot/ui';
import { defaultLocale, getDictionary } from '@betterbot/i18n';
import { ThemeToggle } from '@/components/theme-toggle';
import { APP_VERSION } from '@/lib/version';
import { isInstalled } from '@/lib/install/state';
import { authenticate, createSession, getSessionUser } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; installed?: string }>;
}) {
  if (!(await isInstalled())) {
    redirect('/install');
  }

  const existing = await getSessionUser();
  if (existing) {
    redirect('/dashboard');
  }

  const dict = await getDictionary(defaultLocale);
  const t = dict.auth;
  const params = await searchParams;

  async function login(formData: FormData) {
    'use server';
    const email = String(formData.get('email') ?? '');
    const password = String(formData.get('password') ?? '');
    const result = await authenticate(email, password);

    if (!result.ok) {
      redirect('/login?error=invalid');
    }

    const headerList = await headers();
    await createSession(result.user.id, {
      ip: headerList.get('x-forwarded-for') ?? undefined,
      userAgent: headerList.get('user-agent') ?? undefined,
    });
    redirect('/dashboard');
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-surface px-6 py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm rounded-lg border border-border-subtle bg-surface-raised p-6 sm:p-8">
        <div className="mb-8 flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-md bg-accent text-sm font-bold text-white">
            BB
          </span>
          <span className="text-base font-semibold tracking-tight text-text-primary">
            BetterBot
          </span>
        </div>

        <h1 className="mb-1 text-xl font-semibold text-text-primary">{t.login}</h1>
        <p className="mb-6 text-sm text-text-secondary">
          Accede para administrar tus bots y servidores.
        </p>

        {params.installed === '1' && !params.error && (
          <div className="mb-4">
            <Alert variant="success">
              <p className="font-medium">{dict.install.summary.done}</p>
              <p className="mt-1">{dict.install.summary.doneDescription}</p>
            </Alert>
          </div>
        )}

        {params.error === 'invalid' && (
          <div className="mb-4">
            <Alert variant="danger">{t.invalidCredentials}</Alert>
          </div>
        )}

        <form action={login} className="space-y-4">
          <Input
            name="email"
            type="text"
            label={t.emailOrUsername}
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
          />
          <Input
            name="password"
            type="password"
            label={t.password}
            required
            autoComplete="current-password"
          />
          <Button type="submit" className="w-full">
            {t.submit}
          </Button>
        </form>

        <p className="mt-6 text-center text-[11px] text-text-muted">v{APP_VERSION}</p>
      </div>
    </main>
  );
}
