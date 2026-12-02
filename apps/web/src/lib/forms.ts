import { getRule, isPunishmentType, type Punishment } from '@betterbot/discord';

/** Identificador de Discord (canal, rol, usuario o servidor). */
export const SNOWFLAKE_PATTERN = /^\d{5,25}$/;

export function isSnowflake(value: unknown): value is string {
  return typeof value === 'string' && SNOWFLAKE_PATTERN.test(value);
}

/** Devuelve el identificador recortado si es válido, o `null`. */
export function snowflakeOrNull(value: unknown): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return SNOWFLAKE_PATTERN.test(trimmed) ? trimmed : null;
}

/**
 * Convierte un valor numérico de formulario en un entero dentro del rango. Los
 * valores no numéricos (NaN, Infinity, texto) usan el valor por defecto.
 */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

/** Entero dentro del rango o `null` si el valor no es válido. */
export function intInRange(value: unknown, min: number, max: number): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
}

export interface AutomodRuleEntry {
  rule: string;
  enabled: boolean;
  threshold: number | null;
  window: number | null;
  values: string[];
  punishments: Punishment[];
}

const MAX_RULE_VALUES = 200;
const MAX_WINDOW_SECONDS = 3600;
const MAX_PUNISHMENT_SECONDS = 28 * 24 * 3600;

function sanitizePunishments(raw: unknown): Punishment[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const result: Punishment[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const { type, durationS, text } = entry as Record<string, unknown>;
    if (typeof type !== 'string' || !isPunishmentType(type)) {
      continue;
    }
    const punishment: Punishment = { type };
    if (durationS !== undefined) {
      punishment.durationS = clampInt(durationS, 1, MAX_PUNISHMENT_SECONDS, 600);
    }
    if (typeof text === 'string' && text.trim()) {
      punishment.text = text.trim().slice(0, 500);
    }
    result.push(punishment);
  }
  return result;
}

/**
 * Valida la configuración de reglas que envía el formulario de automod. Ignora
 * las reglas desconocidas y ajusta umbrales e intervalos a los límites de cada
 * regla, de modo que nunca se guardan valores negativos o no numéricos.
 */
export function sanitizeAutomodRules(
  decoded: unknown,
): { ok: true; rules: AutomodRuleEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(decoded)) {
    return { ok: false, error: 'Formato de configuración no válido' };
  }

  const rules: AutomodRuleEntry[] = [];
  const seen = new Set<string>();

  for (const raw of decoded) {
    if (typeof raw !== 'object' || raw === null) {
      continue;
    }
    const entry = raw as Record<string, unknown>;
    const definition = typeof entry.rule === 'string' ? getRule(entry.rule) : undefined;
    if (!definition || seen.has(definition.key)) {
      continue;
    }
    seen.add(definition.key);

    const threshold = definition.threshold
      ? clampInt(
          entry.threshold,
          definition.threshold.min,
          definition.threshold.max,
          definition.threshold.default,
        )
      : null;
    const window = definition.window ? clampInt(entry.window, 1, MAX_WINDOW_SECONDS, 10) : null;
    const values = Array.isArray(entry.values)
      ? [
          ...new Set(
            entry.values
              .map((value) => String(value).trim())
              .filter((value) => value.length > 0 && value.length <= 200),
          ),
        ].slice(0, MAX_RULE_VALUES)
      : [];

    rules.push({
      rule: definition.key,
      enabled: entry.enabled === true,
      threshold,
      window,
      values: definition.list ? values : [],
      punishments: sanitizePunishments(entry.punishments),
    });
  }

  return { ok: true, rules };
}
