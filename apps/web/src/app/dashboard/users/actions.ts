'use server';

import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@betterbot/db/client';
import { hashPassword } from '@/lib/auth/password';
import { getSessionUser, revokeUserSessions, type SessionUser } from '@/lib/auth/session';
import { isBotAccessRole, type BotAccessRole } from '@/lib/auth/roles';
import { checkAdminChange, normalizeUserInput, type UserFormInput } from '@/lib/users/validation';
import { recordAudit } from '@/lib/audit';

export interface UserActionResult {
  ok: boolean;
  error?: string;
  issues?: string[];
}

const USERS_PATH = '/dashboard/users';

/** Solo el administrador de la instancia gestiona usuarios; para el resto, 404. */
async function requireInstanceAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (!user.isInstanceAdmin) {
    notFound();
  }
  return user;
}

function activeAdminCount(): Promise<number> {
  return prisma.user.count({ where: { isInstanceAdmin: true, disabledAt: null } });
}

/**
 * Comprueba la unicidad del correo y del usuario. El usuario se compara sin
 * distinguir mayúsculas para no chocar con cuentas antiguas que las conserven.
 */
async function findConflicts(
  email: string,
  username: string,
  exceptId: string | null,
): Promise<string[]> {
  const issues: string[] = [];

  const byEmail = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (byEmail && byEmail.id !== exceptId) {
    issues.push('Ya existe un usuario con ese correo electrónico');
  }

  const byUsername = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM users WHERE LOWER(username) = ${username}`;
  if (byUsername.some((row) => row.id !== exceptId)) {
    issues.push('Ya existe un usuario con ese nombre de usuario');
  }

  return issues;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  );
}

export async function createUser(input: UserFormInput): Promise<UserActionResult> {
  const actor = await requireInstanceAdmin();

  const parsed = normalizeUserInput(input, { requirePassword: true });
  if (!parsed.ok) {
    return { ok: false, error: 'Revisa los datos del usuario', issues: parsed.issues };
  }
  const data = parsed.data;

  const conflicts = await findConflicts(data.email, data.username, null);
  if (conflicts.length > 0) {
    return { ok: false, error: 'Revisa los datos del usuario', issues: conflicts };
  }

  try {
    const created = await prisma.user.create({
      data: {
        email: data.email,
        username: data.username,
        displayName: data.displayName,
        passwordHash: await hashPassword(data.password ?? ''),
        isInstanceAdmin: data.isInstanceAdmin,
      },
      select: { id: true },
    });

    await recordAudit({
      userId: actor.id,
      action: 'user.create',
      target: created.id,
      after: { email: data.email, username: data.username, isInstanceAdmin: data.isInstanceAdmin },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'El correo o el usuario ya están en uso' };
    }
    throw error;
  }

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function updateUser(userId: string, input: UserFormInput): Promise<UserActionResult> {
  const actor = await requireInstanceAdmin();

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    return { ok: false, error: 'El usuario no existe' };
  }

  const parsed = normalizeUserInput(input, { requirePassword: false });
  if (!parsed.ok) {
    return { ok: false, error: 'Revisa los datos del usuario', issues: parsed.issues };
  }
  const data = parsed.data;

  if (target.isInstanceAdmin && !data.isInstanceAdmin) {
    const blocked = checkAdminChange({
      change: 'demote',
      actorId: actor.id,
      target,
      activeAdminCount: await activeAdminCount(),
    });
    if (blocked) {
      return { ok: false, error: blocked };
    }
  }

  // Un usuario antiguo puede tener mayúsculas: si solo cambia el caso, se conserva.
  const username =
    target.username.toLowerCase() === data.username ? target.username : data.username;

  const conflicts = await findConflicts(data.email, data.username, target.id);
  if (conflicts.length > 0) {
    return { ok: false, error: 'Revisa los datos del usuario', issues: conflicts };
  }

  try {
    await prisma.user.update({
      where: { id: target.id },
      data: {
        email: data.email,
        username,
        displayName: data.displayName,
        isInstanceAdmin: data.isInstanceAdmin,
        ...(data.password ? { passwordHash: await hashPassword(data.password) } : {}),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'El correo o el usuario ya están en uso' };
    }
    throw error;
  }

  // Tras un cambio de contraseña se cierran las sesiones abiertas con la anterior.
  if (data.password && target.id !== actor.id) {
    await revokeUserSessions(target.id);
  }

  await recordAudit({
    userId: actor.id,
    action: 'user.update',
    target: target.id,
    before: {
      email: target.email,
      username: target.username,
      displayName: target.displayName,
      isInstanceAdmin: target.isInstanceAdmin,
    },
    after: {
      email: data.email,
      username,
      displayName: data.displayName,
      isInstanceAdmin: data.isInstanceAdmin,
      passwordChanged: Boolean(data.password),
    },
  });

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function setUserDisabled(
  userId: string,
  disabled: boolean,
): Promise<UserActionResult> {
  const actor = await requireInstanceAdmin();

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    return { ok: false, error: 'El usuario no existe' };
  }

  if (disabled) {
    const blocked = checkAdminChange({
      change: 'disable',
      actorId: actor.id,
      target,
      activeAdminCount: await activeAdminCount(),
    });
    if (blocked) {
      return { ok: false, error: blocked };
    }
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { disabledAt: disabled ? new Date() : null },
  });

  const revoked = disabled ? await revokeUserSessions(target.id) : 0;

  await recordAudit({
    userId: actor.id,
    action: disabled ? 'user.disable' : 'user.enable',
    target: target.id,
    after: { disabled, revokedSessions: revoked },
  });

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function deleteUser(userId: string): Promise<UserActionResult> {
  const actor = await requireInstanceAdmin();

  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: { _count: { select: { ownedBots: true } } },
  });
  if (!target) {
    return { ok: false, error: 'El usuario no existe' };
  }

  const blocked = checkAdminChange({
    change: 'delete',
    actorId: actor.id,
    target,
    activeAdminCount: await activeAdminCount(),
  });
  if (blocked) {
    return { ok: false, error: blocked };
  }

  // Borrar al dueño eliminaría sus bots en cascada: se exige resolverlo antes.
  if (target._count.ownedBots > 0) {
    return {
      ok: false,
      error: 'Este usuario es propietario de bots. Elimínalos antes de borrar la cuenta.',
    };
  }

  await prisma.user.delete({ where: { id: target.id } });

  await recordAudit({
    userId: actor.id,
    action: 'user.delete',
    target: target.id,
    before: { email: target.email, username: target.username },
  });

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function grantBotAccess(
  userId: string,
  botId: string,
  role: BotAccessRole,
): Promise<UserActionResult> {
  const actor = await requireInstanceAdmin();

  if (!isBotAccessRole(role)) {
    return { ok: false, error: 'Rol no válido' };
  }

  const [target, bot] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
    prisma.bot.findUnique({ where: { id: botId }, select: { id: true, ownerId: true } }),
  ]);
  if (!target || !bot) {
    return { ok: false, error: 'El usuario o el bot no existen' };
  }
  if (bot.ownerId === target.id) {
    return { ok: false, error: 'El usuario ya es propietario de este bot' };
  }

  const existing = await prisma.botAccess.findUnique({
    where: { botId_userId: { botId, userId } },
    select: { role: true },
  });

  await prisma.botAccess.upsert({
    where: { botId_userId: { botId, userId } },
    update: { role },
    create: { botId, userId, role },
  });

  await recordAudit({
    userId: actor.id,
    botId,
    action: 'user.bot.grant',
    target: userId,
    before: existing ? { role: existing.role } : undefined,
    after: { role },
  });

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function revokeBotAccess(userId: string, botId: string): Promise<UserActionResult> {
  const actor = await requireInstanceAdmin();

  const removed = await prisma.botAccess.deleteMany({ where: { botId, userId } });
  if (removed.count === 0) {
    return { ok: false, error: 'El usuario no tenía acceso a ese bot' };
  }

  await recordAudit({
    userId: actor.id,
    botId,
    action: 'user.bot.revoke',
    target: userId,
  });

  revalidatePath(USERS_PATH);
  return { ok: true };
}
