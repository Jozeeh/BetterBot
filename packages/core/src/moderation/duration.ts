const UNITS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
  w: 604800,
};

export interface ParsedDuration {
  seconds: number;
  valid: boolean;
  error?: string;
}

/**
 * Convierte una duración como `3h42m` o `7d` a segundos. Admite varios tramos
 * y requiere que cada tramo incluya su unidad.
 */
export function parseDuration(input: string): ParsedDuration {
  const value = input.trim().toLowerCase();
  if (!value) {
    return { seconds: 0, valid: false, error: 'La duración está vacía' };
  }

  if (/^\d+$/.test(value)) {
    return { seconds: Number(value), valid: true };
  }

  const pattern = /(\d+)\s*([smhdw])/g;
  let total = 0;
  let consumed = '';
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value)) !== null) {
    const amount = Number(match[1]);
    const unit = match[2] as keyof typeof UNITS;
    total += amount * (UNITS[unit] ?? 0);
    consumed += match[0];
  }

  if (total === 0) {
    return { seconds: 0, valid: false, error: 'Formato de duración no reconocido' };
  }

  const remainder = value.replace(/\s/g, '').replace(consumed.replace(/\s/g, ''), '');
  if (remainder.length > 0) {
    return { seconds: 0, valid: false, error: 'Formato de duración no reconocido' };
  }

  return { seconds: total, valid: true };
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) {
    return '0 s';
  }

  const parts: string[] = [];
  let remaining = Math.floor(seconds);

  const days = Math.floor(remaining / 86400);
  if (days > 0) {
    parts.push(`${days} d`);
    remaining %= 86400;
  }

  const hours = Math.floor(remaining / 3600);
  if (hours > 0) {
    parts.push(`${hours} h`);
    remaining %= 3600;
  }

  const minutes = Math.floor(remaining / 60);
  if (minutes > 0) {
    parts.push(`${minutes} min`);
    remaining %= 60;
  }

  if (remaining > 0 && parts.length < 3) {
    parts.push(`${remaining} s`);
  }

  return parts.join(' ');
}

export function expiresAt(from: Date, seconds: number): Date {
  return new Date(from.getTime() + seconds * 1000);
}

/** Límite que Discord impone al aislamiento temporal de un miembro. */
export const MAX_TIMEOUT_SECONDS = 28 * 86400;
