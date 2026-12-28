import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { isInstalled } from '@/lib/install/state';
import { getUpdateStatus } from '@/lib/update/check';
import { loadSidebarData } from './sidebar-data';
import { DashboardSidebar } from './sidebar';

async function checkUpdateAvailable(): Promise<boolean> {
  try {
    const status = await getUpdateStatus();
    return status.updateAvailable;
  } catch {
    return false;
  }
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await isInstalled())) {
    redirect('/install');
  }

  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const { bots } = await loadSidebarData();
  const updateAvailable = user.isInstanceAdmin ? await checkUpdateAvailable() : false;

  return (
    <div className="min-h-dvh bg-surface">
      <DashboardSidebar
        user={{ username: user.username, isInstanceAdmin: user.isInstanceAdmin }}
        bots={bots}
        updateAvailable={updateAvailable}
      />
      <div className="lg:pl-64">
        <div className="pt-16 lg:pt-0">{children}</div>
      </div>
    </div>
  );
}
