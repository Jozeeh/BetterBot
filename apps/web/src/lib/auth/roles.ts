/**
 * Roles de acceso a un bot. La resolución es pura (sin base de datos ni Next)
 * para poder probarla de forma aislada.
 */

/** Roles que se pueden asignar a otro usuario mediante `BotAccess`. */
export const BOT_ACCESS_ROLES = ['admin', 'viewer'] as const;
export type BotAccessRole = (typeof BOT_ACCESS_ROLES)[number];

/**
 * Rol efectivo de un usuario sobre un bot:
 * - `owner`: dueño del bot o administrador de la instancia. Control total.
 * - `admin`: gestiona el bot por completo, pero no es su dueño.
 * - `viewer`: solo lectura.
 */
export type BotRole = 'owner' | BotAccessRole;

export const BOT_ROLE_LABELS: Record<BotRole, string> = {
  owner: 'Propietario',
  admin: 'Administrador',
  viewer: 'Solo lectura',
};

export function isBotAccessRole(value: unknown): value is BotAccessRole {
  return typeof value === 'string' && (BOT_ACCESS_ROLES as readonly string[]).includes(value);
}

/**
 * Convierte el valor guardado en `BotAccess.role` en un rol conocido. Cualquier
 * valor desconocido se trata como `viewer`: ante la duda, el menor privilegio.
 */
export function normalizeAccessRole(value: unknown): BotAccessRole {
  return isBotAccessRole(value) ? value : 'viewer';
}

export interface RoleSubject {
  id: string;
  isInstanceAdmin: boolean;
}

/**
 * Resuelve el rol efectivo en este orden: administrador de la instancia, dueño
 * del bot y, por último, la fila de `BotAccess`. Devuelve `null` si el usuario
 * no tiene ningún acceso, en cuyo caso el bot debe tratarse como inexistente.
 */
export function resolveBotRole(
  user: RoleSubject,
  bot: { ownerId: string },
  access: { role: string } | null | undefined,
): BotRole | null {
  if (user.isInstanceAdmin) {
    return 'owner';
  }
  if (bot.ownerId === user.id) {
    return 'owner';
  }
  if (access) {
    return normalizeAccessRole(access.role);
  }
  return null;
}

/** Indica si el rol permite modificar la configuración del bot. */
export function canWrite(role: BotRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}
