import { describe, expect, it } from 'vitest';
import { createBudget, checkBudget, consumeBudget, planPolling, chunk } from '../src/index';

describe('presupuesto de cuota', () => {
  it('permite llamadas dentro del límite', () => {
    const budget = createBudget(3, 60_000);
    expect(consumeBudget(budget)).toBe(true);
    expect(consumeBudget(budget)).toBe(true);
    expect(consumeBudget(budget)).toBe(true);
  });

  it('bloquea al agotar el límite', () => {
    const budget = createBudget(1, 60_000);
    expect(consumeBudget(budget)).toBe(true);
    expect(consumeBudget(budget)).toBe(false);
  });

  it('informa del tiempo de espera restante', () => {
    const budget = createBudget(1, 60_000);
    consumeBudget(budget);
    const check = checkBudget(budget);
    expect(check.allowed).toBe(false);
    expect(check.retryAfterMs).toBeGreaterThan(0);
  });

  it('reinicia al cambiar de ventana', () => {
    const budget = createBudget(1, 1000);
    const start = Date.now();
    expect(consumeBudget(budget, 1, start)).toBe(true);
    expect(consumeBudget(budget, 1, start + 500)).toBe(false);
    expect(consumeBudget(budget, 1, start + 1500)).toBe(true);
  });

  it('devuelve el restante correcto', () => {
    const budget = createBudget(10, 60_000);
    consumeBudget(budget, 4);
    expect(checkBudget(budget).remaining).toBe(6);
  });
});

describe('planificación de sondeo', () => {
  it('toma tantas cuentas como permite el presupuesto', () => {
    const plan = planPolling(['a', 'b', 'c', 'd', 'e'], 2, 1);
    expect(plan.batch).toEqual(['a', 'b']);
    expect(plan.deferred).toEqual(['c', 'd', 'e']);
  });

  it('procesa todo cuando hay presupuesto suficiente', () => {
    const plan = planPolling(['a', 'b', 'c'], 100, 5);
    expect(plan.batch).toHaveLength(3);
    expect(plan.deferred).toHaveLength(0);
  });

  it('no devuelve nada sin presupuesto', () => {
    const plan = planPolling(['a', 'b'], 100, 0);
    expect(plan.batch).toHaveLength(0);
    expect(plan.deferred).toHaveLength(2);
  });

  it('elimina duplicados antes de repartir', () => {
    const plan = planPolling(['a', 'a', 'b'], 100, 5);
    expect(plan.batch).toEqual(['a', 'b']);
  });
});

describe('chunk', () => {
  it('divide en bloques del tamaño indicado', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('devuelve un bloque con todo si el tamaño no es válido', () => {
    expect(chunk([1, 2], 0)).toEqual([[1, 2]]);
  });

  it('devuelve vacío para una lista vacía', () => {
    expect(chunk([], 3)).toEqual([]);
  });
});
