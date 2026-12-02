import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { isInstalled } from '@/lib/install/state';
import { loadSidebarData } from './sidebar-data';
import { DashboardSidebar } from './sidebar';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await isInstalled())) {
    redirect('/install');
  }

  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const { bots } = await loadSidebarData();

  return (
    <div className="min-h-dvh bg-surface">
      <DashboardSidebar
        user={{ username: user.username, isInstanceAdmin: user.isInstanceAdmin }}
        bots={bots}
      />
      <div className="lg:pl-64">
        <div className="pt-16 lg:pt-0">{children}</div>
      </div>
    </div>
  );
}
