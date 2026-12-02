import { describe, expect, it } from 'vitest';
import {
  clampInt,
  intInRange,
  isSnowflake,
  sanitizeAutomodRules,
  snowflakeOrNull,
} from '../src/lib/forms';

describe('identificadores de Discord', () => {
  it('acepta identificadores numéricos y recorta espacios', () => {
    expect(isSnowflake('123456789012345678')).toBe(true);
    expect(snowflakeOrNull(' 123456789012345678 ')).toBe('123456789012345678');
  });

  it('rechaza menciones, texto y valores vacíos', () => {
    expect(isSnowflake('<#123456789012345678>')).toBe(false);
    expect(snowflakeOrNull('general')).toBeNull();
    expect(snowflakeOrNull('')).toBeNull();
    expect(snowflakeOrNull(undefined)).toBeNull();
  });
});

describe('números de formulario', () => {
  it('ajusta al rango y trunca decimales', () => {
    expect(clampInt(5.7, 1, 10, 3)).toBe(5);
    expect(clampInt(-4, 1, 10, 3)).toBe(1);
    expect(clampInt(99, 1, 10, 3)).toBe(10);
  });

  it('usa el valor por defecto con NaN o texto', () => {
    expect(clampInt(Number.NaN, 1, 10, 3)).toBe(3);
    expect(clampInt('abc', 1, 10, 3)).toBe(3);
    expect(clampInt(Number.POSITIVE_INFINITY, 1, 10, 3)).toBe(3);
  });

  it('valida enteros estrictos dentro del rango', () => {
    expect(intInRange(12, 1, 12)).toBe(12);
    expect(intInRange(13, 1, 12)).toBeNull();
    expect(intInRange(1.5, 1, 12)).toBeNull();
    expect(intInRange(Number.NaN, 1, 12)).toBeNull();
  });
});

describe('reglas de automod', () => {
  it('rechaza un JSON que no es una lista', () => {
    expect(sanitizeAutomodRules({ rule: 'spam' }).ok).toBe(false);
  });

  it('descarta reglas desconocidas, duplicadas o mal formadas', () => {
    const result = sanitizeAutomodRules([
      { rule: 'inventada', enabled: true },
      null,
      { rule: 'spam', enabled: true },
      { rule: 'spam', enabled: false },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rules.map((rule) => rule.rule)).toEqual(['spam']);
      expect(result.rules[0]?.enabled).toBe(true);
    }
  });

  it('no falla cuando faltan los castigos y filtra los no válidos', () => {
    const result = sanitizeAutomodRules([
      { rule: 'caps', enabled: true },
      { rule: 'censor', enabled: true, punishments: [{ type: 'ban' }, { type: 'explotar' }] },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rules[0]?.punishments).toEqual([]);
      expect(result.rules[1]?.punishments).toEqual([{ type: 'ban' }]);
    }
  });

  it('ajusta umbrales negativos a los límites de la regla', () => {
    const result = sanitizeAutomodRules([
      { rule: 'spam', enabled: true, threshold: -5, window: -1 },
      { rule: 'caps', enabled: true, threshold: 10 },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rules[0]?.threshold).toBe(1);
      expect(result.rules[0]?.window).toBe(1);
      expect(result.rules[1]?.threshold).toBe(50);
      expect(result.rules[1]?.window).toBeNull();
    }
  });

  it('solo conserva listas en las reglas que las usan', () => {
    const result = sanitizeAutomodRules([
      { rule: 'censor', enabled: true, values: [' spam ', '', 'spam', 'otra'] },
      { rule: 'spam', enabled: true, values: ['ignorado'] },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rules[0]?.values).toEqual(['spam', 'otra']);
      expect(result.rules[1]?.values).toEqual([]);
    }
  });
});
