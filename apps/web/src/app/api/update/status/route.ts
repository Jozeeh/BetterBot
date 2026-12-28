import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/session';
import { detectDeployment } from '@/lib/update/deployment';
import { readUpdateLogTail, readUpdateState } from '@/lib/update/state';
import { APP_VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';

/** Estado de una actualización en curso; solo para administradores. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (!user.isInstanceAdmin) {
    return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  }

  const [state, deployment, log] = await Promise.all([
    readUpdateState(),
    detectDeployment(),
    readUpdateLogTail(40),
  ]);

  return NextResponse.json({ state, deployment, current: APP_VERSION, log });
}
