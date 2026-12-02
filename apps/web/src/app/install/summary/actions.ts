'use server';

import { redirect } from 'next/navigation';
import { runInstallation } from '@/lib/install/run';

export async function installAction(): Promise<void> {
  const result = await runInstallation();
  if (!result.ok) {
    redirect(`/install/summary?error=${encodeURIComponent(result.message)}`);
  }
  // El asistente queda cerrado: el aviso de instalación completada lo muestra el login.
  redirect('/login?installed=1');
}
