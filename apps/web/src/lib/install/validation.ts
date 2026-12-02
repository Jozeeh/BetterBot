import { hash } from 'node:crypto';

export interface PasswordPolicyResult {
  valid: boolean;
  score: number;
  issues: string[];
}

const COMMON_PASSWORDS = new Set([
  'password',
  '123456789012',
  'qwertyuiopas',
  'administrador',
  'contraseña123',
  'password1234',
]);

/**
 * Evalúa la fortaleza de una contraseña. No se apoya en servicios externos para
 * que el instalador funcione en servidores sin salida a internet.
 */
export function evaluatePassword(password: string): PasswordPolicyResult {
  const issues: string[] = [];
  let score = 0;

  if (password.length < 12) {
    issues.push('La contraseña debe tener al menos 12 caracteres.');
  } else {
    score += 1;
  }

  if (password.length >= 16) {
    score += 1;
  }

  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score += 1;
  } else {
    issues.push('Combina letras minúsculas y mayúsculas.');
  }

  if (/\d/.test(password)) {
    score += 1;
  } else {
    issues.push('Incluye al menos un número.');
  }

  if (/[^\w\s]/.test(password)) {
    score += 1;
  } else {
    issues.push('Incluye al menos un símbolo.');
  }

  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    issues.push('La contraseña es demasiado común.');
  }

  if (/(.)\1{3,}/.test(password)) {
    issues.push('Evita repetir el mismo carácter varias veces seguidas.');
  }

  return {
    valid: issues.length === 0 && score >= 4,
    score: Math.min(score, 5),
    issues,
  };
}

export function isEmailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isUsernameValid(username: string): boolean {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(username.trim());
}

/**
 * Deriva una clave de sesión estable a partir de la contraseña. Se usa durante
 * la instalación para no guardar la contraseña en el archivo de estado.
 */
export function deriveSetupFingerprint(password: string, salt: string): string {
  return hash('sha256', `${salt}:${password}`).slice(0, 16);
}
