export type PollVoteAction = 'add' | 'remove';

export interface PollVotePlan {
  /** Votos existentes que deben eliminarse. */
  remove: string[];
  /** Opciones en las que hay que insertar un voto nuevo. */
  add: string[];
  /** Indica si la interacción no produce cambios. */
  ignored: boolean;
  reason?: string;
}

export interface PollVoteInput {
  /** Si la encuesta admite varios votos por persona. */
  multi: boolean;
  /** Opción sobre la que se ha pulsado. */
  optionId: string;
  /** Opciones en las que el usuario ya había votado. */
  currentOptionIds: string[];
  /** Acción solicitada: votar o retirar. */
  action: PollVoteAction;
  /** Identificador de la opción preferida en modo de voto único. */
  selected?: string;
}

/**
 * Decide qué votos insertar y cuáles borrar.
 *
 * - Con `multi` activo, cada opción se alterna de forma independiente.
 * - Sin `multi`, votar por una opción reemplaza el voto anterior.
 */
export function planPollVote(input: PollVoteInput): PollVotePlan {
  const has = input.currentOptionIds.includes(input.optionId);

  if (input.action === 'remove') {
    if (!has) {
      return { remove: [], add: [], ignored: true, reason: 'No había votado en esta opción' };
    }
    return { remove: [input.optionId], add: [], ignored: false };
  }

  if (input.multi) {
    if (has) {
      return { remove: [], add: [], ignored: true, reason: 'Ya votó en esta opción' };
    }
    return { remove: [], add: [input.optionId], ignored: false };
  }

  if (has) {
    return { remove: [], add: [], ignored: true, reason: 'Ya votó en esta opción' };
  }

  return {
    remove: input.currentOptionIds.filter((id) => id !== input.optionId),
    add: [input.optionId],
    ignored: false,
  };
}

export interface PollTally {
  optionId: string;
  label: string;
  votes: number;
  percentage: number;
}

/**
 * Calcula el recuento por opción a partir de los votos registrados. El total se
 * cuenta por votantes cuando la encuesta es única y por votos cuando es múltiple.
 */
export function tallyVotes(
  options: Array<{ id: string; label: string; position: number }>,
  votes: Array<{ optionId: string; userId: string }>,
  multi: boolean,
): PollTally[] {
  const counts = new Map<string, number>();
  const voters = new Set<string>();

  for (const vote of votes) {
    counts.set(vote.optionId, (counts.get(vote.optionId) ?? 0) + 1);
    voters.add(vote.userId);
  }

  const total = multi ? votes.length : voters.size;

  return [...options]
    .sort((left, right) => left.position - right.position)
    .map((option) => {
      const count = counts.get(option.id) ?? 0;
      return {
        optionId: option.id,
        label: option.label,
        votes: count,
        percentage: total === 0 ? 0 : Math.round((count / total) * 100),
      };
    });
}

export function formatTally(tally: PollTally[]): string {
  if (tally.length === 0) {
    return 'Sin opciones.';
  }

  return tally
    .map(
      (entry, index) =>
        `${index + 1}. ${entry.label} — ${entry.votes} ${entry.votes === 1 ? 'voto' : 'votos'} (${entry.percentage}%)`,
    )
    .join('\n');
}
