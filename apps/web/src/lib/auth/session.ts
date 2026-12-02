import { cookies } from 'next/headers';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { prisma } from '@betterbot/db/client';
import { verifyPassword } from './password';

const SESSION_COOKIE = 'bb_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

export interface SessionUser {
  id: string;
  email: string;
  username: string;
  isInstanceAdmin: boolean;
  locale: string;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: string, meta: { ip?: string; userAgent?: string }) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      ip: meta.ip,
      userAgent: meta.userAgent,
      expiresAt,
    },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });

  return { token, expiresAt };
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    await prisma.session
      .updateMany({
        where: { tokenHash: hashToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      })
      .catch(() => undefined);
  }

  store.delete(SESSION_COOKIE);
}

/** Revoca todas las sesiones activas de un usuario. Devuelve cuántas se cerraron. */
export async function revokeUserSessions(userId: string): Promise<number> {
  const result = await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.disabledAt) {
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    username: session.user.username,
    isInstanceAdmin: session.user.isInstanceAdmin,
    locale: session.user.locale,
  };
}

/** Hash con formato válido que nunca coincide; iguala el coste de un usuario inexistente. */
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA';

/**
 * Busca un usuario por correo o por nombre de usuario. Si el valor contiene `@`
 * se trata como correo; si no, como usuario. Los correos y los usuarios nuevos
 * se guardan en minúsculas, así que la búsqueda directa usa el índice único.
 * Las cuentas antiguas pueden conservar mayúsculas en el usuario: para ellas se
 * hace una comparación sin distinguir mayúsculas, y solo se acepta si identifica
 * a una única cuenta.
 */
export async function findUserByLogin(login: string) {
  const value = login.trim();
  if (!value || value.length > 254) {
    return null;
  }

  const normalized = value.toLowerCase();
  if (value.includes('@')) {
    return prisma.user.findUnique({ where: { email: normalized } });
  }

  const direct = await prisma.user.findUnique({ where: { username: normalized } });
  if (direct) {
    return direct;
  }

  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM users WHERE LOWER(username) = ${normalized}`;
  if (rows.length !== 1 || !rows[0]) {
    return null;
  }
  return prisma.user.findUnique({ where: { id: rows[0].id } });
}

/**
 * Comprueba las credenciales. `login` admite el correo o el nombre de usuario.
 * El resultado nunca distingue entre usuario inexistente y contraseña errónea.
 */
export async function authenticate(
  login: string,
  password: string,
): Promise<{ ok: true; user: SessionUser } | { ok: false; reason: 'invalid' | 'disabled' }> {
  const user = await findUserByLogin(login);

  if (!user) {
    // Se ejecuta igualmente una verificación para no filtrar la existencia del usuario.
    await verifyPassword(password, DUMMY_HASH);
    return { ok: false, reason: 'invalid' };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return { ok: false, reason: 'invalid' };
  }

  if (user.disabledAt) {
    return { ok: false, reason: 'disabled' };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      isInstanceAdmin: user.isInstanceAdmin,
      locale: user.locale,
    },
  };
}

export function tokensMatch(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export { SESSION_COOKIE };
