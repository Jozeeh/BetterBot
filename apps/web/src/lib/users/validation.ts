import { evaluatePassword, isEmailValid, isUsernameValid } from '../install/validation';

export interface UserFormInput {
  email: string;
  username: string;
  displayName?: string | null;
  password?: string | null;
  isInstanceAdmin: boolean;
}

export interface NormalizedUser {
  email: string;
  username: string;
  displayName: string | null;
  /** Contraseña nueva en claro, solo si se ha escrito una. */
  password: string | null;
  isInstanceAdmin: boolean;
}

const MAX_EMAIL_LENGTH = 254;
const MAX_DISPLAY_NAME_LENGTH = 64;

/**
 * Valida y normaliza los datos del formulario de usuarios. Aplica las mismas
 * reglas que el instalador: correo válido, usuario de 3 a 32 caracteres y la
 * política de contraseñas. El correo y el usuario se guardan en minúsculas para
 * que el inicio de sesión no distinga mayúsculas.
 *
 * Con `requirePassword` desactivado (edición), una contraseña vacía significa
 * que se conserva la actual.
 */
export function normalizeUserInput(
  input: UserFormInput,
  options: { requirePassword: boolean },
): { ok: true; data: NormalizedUser } | { ok: false; issues: string[] } {
  const issues: string[] = [];

  const email = String(input.email ?? '')
    .trim()
    .toLowerCase();
  const username = String(input.username ?? '')
    .trim()
    .toLowerCase();
  const displayName = String(input.displayName ?? '').trim();
  const password = String(input.password ?? '');

  if (!isEmailValid(email) || email.length > MAX_EMAIL_LENGTH) {
    issues.push('El correo electrónico no es válido');
  }
  if (!isUsernameValid(username)) {
    issues.push(
      'El usuario debe tener entre 3 y 32 caracteres: letras, números, puntos, guiones o guiones bajos',
    );
  }
  if (displayName.length > MAX_DISPLAY_NAME_LENGTH) {
    issues.push(`El nombre visible no puede superar ${MAX_DISPLAY_NAME_LENGTH} caracteres`);
  }

  if (password || options.requirePassword) {
    const policy = evaluatePassword(password);
    if (!policy.valid) {
      issues.push(...policy.issues);
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    data: {
      email,
      username,
      displayName: displayName || null,
      password: password || null,
      isInstanceAdmin: input.isInstanceAdmin === true,
    },
  };
}

export type AdminChange = 'delete' | 'disable' | 'demote';

/**
 * Impide que la instancia se quede sin administradores y que un administrador
 * se bloquee a sí mismo. `activeAdminCount` cuenta los administradores no
 * deshabilitados, incluido el usuario afectado si lo es.
 */
export function checkAdminChange(params: {
  change: AdminChange;
  actorId: string;
  target: { id: string; isInstanceAdmin: boolean; disabledAt: Date | null };
  activeAdminCount: number;
}): string | null {
  const { change, actorId, target, activeAdminCount } = params;

  if (target.id === actorId) {
    if (change === 'delete') return 'No puedes eliminar tu propia cuenta';
    if (change === 'disable') return 'No puedes deshabilitar tu propia cuenta';
    return 'No puedes quitarte el rol de administrador a ti mismo';
  }

  const removesActiveAdmin = target.isInstanceAdmin && !target.disabledAt;
  if (removesActiveAdmin && activeAdminCount <= 1) {
    return 'La instancia necesita al menos un administrador activo';
  }

  return null;
}
