export type SuggestionVoteValue = -1 | 0 | 1;

export interface SuggestionVotePlan {
  /** Valor que debe guardarse en la tabla de votos. */
  value: SuggestionVoteValue;
  /** Indica que el voto previo debe eliminarse. */
  remove: boolean;
  ignored: boolean;
  reason?: string;
}

export interface SuggestionVoteInput {
  /** Valor actual del usuario, si ya había votado. */
  currentValue: SuggestionVoteValue | null;
  /** Voto solicitado. */
  requested: SuggestionVoteValue;
  /** Indica si la sugerencia ya fue decidida. */
  closed: boolean;
}

/**
 * Resuelve el voto de una sugerencia. Volver a pulsar el mismo botón retira el
 * voto, y cambiar de sentido lo reemplaza sin sumar dos veces.
 */
export function planSuggestionVote(input: SuggestionVoteInput): SuggestionVotePlan {
  if (input.closed) {
    return { value: 0, remove: false, ignored: true, reason: 'La sugerencia ya fue decidida' };
  }

  if (input.requested === 0) {
    return { value: 0, remove: true, ignored: false };
  }

  if (input.currentValue === input.requested) {
    return { value: 0, remove: true, ignored: false };
  }

  return { value: input.requested, remove: false, ignored: false };
}

export interface SuggestionScore {
  up: number;
  down: number;
  score: number;
}

export function scoreVotes(votes: Array<{ value: number }>): SuggestionScore {
  let up = 0;
  let down = 0;

  for (const vote of votes) {
    if (vote.value > 0) {
      up += 1;
    } else if (vote.value < 0) {
      down += 1;
    }
  }

  return { up, down, score: up - down };
}

/** Color del embed según el balance de votos y el umbral configurado. */
export function suggestionColor(score: SuggestionScore, limit: number): number {
  if (limit > 0 && score.score >= limit) {
    return 0x3ba55d;
  }
  if (limit > 0 && score.score <= -limit) {
    return 0xed4245;
  }
  return 0x5865f2;
}
