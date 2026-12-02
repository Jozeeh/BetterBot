import { NextResponse, type NextRequest } from 'next/server';

/**
 * Expone la ruta actual como cabecera para que los layouts de servidor puedan
 * derivar el bot y el servidor activos sin recibir los segmentos dinámicos.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set('x-pathname', request.nextUrl.pathname);

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/dashboard/:path*'],
};
