export interface LevelCardStyle {
  background?: string | null;
  color?: string | null;
  accent?: string | null;
  opacity?: number | null;
}

export const DEFAULT_CARD_STYLE: Required<LevelCardStyle> = {
  background: null,
  color: '#5865f2',
  accent: '#eef1f6',
  opacity: 100,
};

/**
 * Compone el estilo de la tarjeta. El del usuario tiene prioridad y cada campo
 * ausente se hereda del estilo del servidor; si tampoco existe, se usan los
 * valores por defecto.
 */
export function resolveCardStyle(
  userCard: LevelCardStyle | null,
  serverCard: LevelCardStyle | null,
): Required<LevelCardStyle> {
  const pick = <K extends keyof LevelCardStyle>(key: K): Required<LevelCardStyle>[K] => {
    const userValue = userCard?.[key];
    if (userValue !== undefined && userValue !== null && userValue !== '') {
      return userValue as Required<LevelCardStyle>[K];
    }

    const serverValue = serverCard?.[key];
    if (serverValue !== undefined && serverValue !== null && serverValue !== '') {
      return serverValue as Required<LevelCardStyle>[K];
    }

    return DEFAULT_CARD_STYLE[key];
  };

  return {
    background: pick('background'),
    color: pick('color'),
    accent: pick('accent'),
    opacity: pick('opacity'),
  };
}

/** Normaliza un color hexadecimal a la forma `#rrggbb`. */
export function normalizeHex(value: string | null | undefined, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const trimmed = value.trim();
  if (!/^#?[0-9a-f]{6}$/i.test(trimmed)) {
    return fallback;
  }
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

/** Convierte una opacidad de 0-100 al rango alfa que usa el lienzo. */
export function opacityToAlpha(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 1;
  }
  return Math.max(0, Math.min(value, 100)) / 100;
}
