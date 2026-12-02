import { NextResponse } from 'next/server';
import { destroySession } from '@/lib/auth/session';

/** Cierra la sesión y vuelve al inicio de sesión. */
export async function POST(request: Request) {
  await destroySession();
  return NextResponse.redirect(new URL('/login', request.url), { status: 303 });
}
