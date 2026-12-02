import { describe, expect, it } from 'vitest';
import { planSuggestionVote, scoreVotes, suggestionColor } from '../src/index';

describe('planSuggestionVote', () => {
  it('registra un voto positivo nuevo', () => {
    const plan = planSuggestionVote({ currentValue: null, requested: 1, closed: false });
    expect(plan).toEqual({ value: 1, remove: false, ignored: false });
  });

  it('registra un voto negativo nuevo', () => {
    const plan = planSuggestionVote({ currentValue: null, requested: -1, closed: false });
    expect(plan.value).toBe(-1);
  });

  it('retira el voto al repetir el mismo botón', () => {
    const plan = planSuggestionVote({ currentValue: 1, requested: 1, closed: false });
    expect(plan.remove).toBe(true);
    expect(plan.ignored).toBe(false);
  });

  it('cambia de positivo a negativo sin sumar dos veces', () => {
    const plan = planSuggestionVote({ currentValue: 1, requested: -1, closed: false });
    expect(plan.value).toBe(-1);
    expect(plan.remove).toBe(false);
  });

  it('ignora el voto cuando la sugerencia está cerrada', () => {
    const plan = planSuggestionVote({ currentValue: null, requested: 1, closed: true });
    expect(plan.ignored).toBe(true);
    expect(plan.reason).toContain('decidida');
  });

  it('elimina el voto cuando se solicita el valor cero', () => {
    const plan = planSuggestionVote({ currentValue: 1, requested: 0, closed: false });
    expect(plan.remove).toBe(true);
  });
});

describe('scoreVotes', () => {
  it('suma positivos y negativos por separado', () => {
    const score = scoreVotes([{ value: 1 }, { value: 1 }, { value: -1 }]);
    expect(score).toEqual({ up: 2, down: 1, score: 1 });
  });

  it('devuelve cero sin votos', () => {
    expect(scoreVotes([])).toEqual({ up: 0, down: 0, score: 0 });
  });

  it('ignora los valores neutros', () => {
    const score = scoreVotes([{ value: 0 }, { value: 1 }]);
    expect(score.up).toBe(1);
    expect(score.down).toBe(0);
  });

  it('puede dar un balance negativo', () => {
    expect(scoreVotes([{ value: -1 }, { value: -1 }]).score).toBe(-2);
  });
});

describe('suggestionColor', () => {
  it('usa verde al superar el umbral positivo', () => {
    expect(suggestionColor({ up: 5, down: 0, score: 5 }, 5)).toBe(0x3ba55d);
  });

  it('usa rojo al superar el umbral negativo', () => {
    expect(suggestionColor({ up: 0, down: 5, score: -5 }, 5)).toBe(0xed4245);
  });

  it('usa el color neutro dentro del umbral', () => {
    expect(suggestionColor({ up: 2, down: 1, score: 1 }, 5)).toBe(0x5865f2);
  });

  it('mantiene el color neutro cuando el umbral es cero', () => {
    expect(suggestionColor({ up: 10, down: 0, score: 10 }, 0)).toBe(0x5865f2);
  });
});
