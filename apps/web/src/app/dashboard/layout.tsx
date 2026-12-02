import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { isInstalled } from '@/lib/install/state';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await isInstalled())) {
    redirect('/install');
  }

  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  return <>{children}</>;
}
