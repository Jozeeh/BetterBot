export interface QuotaBudget {
  /** Llamadas permitidas por ventana. */
  limit: number;
  /** Duración de la ventana en milisegundos. */
  windowMs: number;
  used: number;
  windowStart: number;
}

export interface BudgetCheck {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

/**
 * Controla el consumo de una API externa dentro de una ventana móvil. Se usa
 * para repartir la cuota entre todas las suscripciones de la instancia sin
 * agotar el límite del proveedor.
 */
export function createBudget(limit: number, windowMs: number): QuotaBudget {
  return { limit, windowMs, used: 0, windowStart: Date.now() };
}

export function checkBudget(budget: QuotaBudget, now = Date.now()): BudgetCheck {
  if (now - budget.windowStart >= budget.windowMs) {
    budget.used = 0;
    budget.windowStart = now;
  }

  const remaining = Math.max(0, budget.limit - budget.used);
  return {
    allowed: remaining > 0,
    remaining,
    retryAfterMs: remaining > 0 ? 0 : budget.windowMs - (now - budget.windowStart),
  };
}

export function consumeBudget(budget: QuotaBudget, amount = 1, now = Date.now()): boolean {
  const check = checkBudget(budget, now);
  if (!check.allowed) {
    return false;
  }
  budget.used += amount;
  return true;
}

export interface PollPlan {
  /** Identificadores que se consultan en esta ronda. */
  batch: string[];
  /** Identificadores que quedan para la siguiente ronda. */
  deferred: string[];
  /** Tamaño de lote por llamada. */
  batchSize: number;
}

/**
 * Reparte las suscripciones en lotes que caben en una llamada a la API. Las que
 * no entran se posponen a la siguiente ronda, de modo que todas reciben servicio.
 */
export function planPolling(
  accounts: string[],
  maxPerCall: number,
  budgetRemaining: number,
): PollPlan {
  const unique = [...new Set(accounts)];
  const callsAvailable = Math.max(0, budgetRemaining);
  const capacity = Math.max(0, callsAvailable * maxPerCall);
  const batch = unique.slice(0, capacity);
  const deferred = unique.slice(capacity);

  return {
    batch,
    deferred,
    batchSize: Math.min(maxPerCall, batch.length),
  };
}

export function chunk<T>(items: T[], size: number): T[][] {
  if (size <= 0) {
    return [items];
  }
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}
