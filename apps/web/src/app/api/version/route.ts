import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth/session';
import { APP_VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';

/** Devuelve la versión de la aplicación a usuarios autenticados. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  return NextResponse.json({ version: APP_VERSION });
}
