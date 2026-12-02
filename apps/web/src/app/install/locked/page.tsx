import { redirect } from 'next/navigation';
import { isInstalled } from '@/lib/install/state';

export const dynamic = 'force-dynamic';

/**
 * Ruta conservada por compatibilidad con enlaces antiguos. Nunca muestra nada:
 * con la instancia instalada lleva al login y, si no, al asistente.
 */
export default async function LockedPage(): Promise<never> {
  if (await isInstalled()) {
    redirect('/login');
  }
  redirect('/install');
}
