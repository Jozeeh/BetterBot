import { describe, expect, it } from 'vitest';
import { parseDuration, formatDuration, MAX_TIMEOUT_SECONDS } from '../src/moderation/duration';

describe('parseDuration', () => {
  it('interpreta un número sin unidad como segundos', () => {
    expect(parseDuration('30')).toEqual({ seconds: 30, valid: true });
  });

  it('interpreta un solo tramo', () => {
    expect(parseDuration('7d').seconds).toBe(604800);
  });

  it('suma varios tramos', () => {
    expect(parseDuration('3h42m').seconds).toBe(3 * 3600 + 42 * 60);
  });

  it('admite espacios entre tramos', () => {
    expect(parseDuration('1d 2h').seconds).toBe(86400 + 7200);
  });

  it('rechaza una duración vacía', () => {
    expect(parseDuration('').valid).toBe(false);
  });

  it('rechaza un formato sin unidad reconocible', () => {
    expect(parseDuration('abc').valid).toBe(false);
  });

  it('rechaza texto sobrante', () => {
    expect(parseDuration('3hxyz').valid).toBe(false);
  });
});

describe('formatDuration', () => {
  it('formatea días, horas y minutos', () => {
    expect(formatDuration(90000)).toBe('1 d 1 h');
  });

  it('devuelve cero para valores no positivos', () => {
    expect(formatDuration(0)).toBe('0 s');
  });
});

describe('límite de aislamiento', () => {
  it('coincide con el máximo de Discord', () => {
    expect(MAX_TIMEOUT_SECONDS).toBe(2419200);
  });
});
