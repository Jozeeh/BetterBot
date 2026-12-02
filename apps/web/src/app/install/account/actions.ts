'use server';

import { hashPassword } from '@/lib/auth/password';
import { isEmailValid, isUsernameValid, evaluatePassword } from '@/lib/install/validation';

export async function validateAccountAction(payload: {
  email: string;
  username: string;
  password: string;
  confirm: string;
}): Promise<{ ok: boolean; issues: string[] }> {
  const issues: string[] = [];

  if (!isEmailValid(payload.email)) {
    issues.push('El correo electrónico no es válido.');
  }
  if (!isUsernameValid(payload.username)) {
    issues.push('El usuario debe tener entre 3 y 32 caracteres alfanuméricos.');
  }
  if (payload.password !== payload.confirm) {
    issues.push('Las contraseñas no coinciden.');
  }

  const policy = evaluatePassword(payload.password);
  if (!policy.valid) {
    issues.push(...policy.issues);
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  // Se valida que el hash se pueda calcular antes de escribir nada en disco.
  await hashPassword(payload.password);
  return { ok: true, issues: [] };
}
