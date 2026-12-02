'use server';

import { redirect } from 'next/navigation';
import { runInstallation } from '@/lib/install/run';

export async function installAction(): Promise<void> {
  const result = await runInstallation();
  if (!result.ok) {
    redirect(`/install/summary?error=${encodeURIComponent(result.message)}`);
  }
  redirect('/install/summary?done=1');
}
