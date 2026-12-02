import { describe, expect, it } from 'vitest';
import { planPollVote, tallyVotes, formatTally } from '../src/index';

describe('planPollVote (voto único)', () => {
  it('añade el primer voto', () => {
    const plan = planPollVote({
      multi: false,
      optionId: 'a',
      currentOptionIds: [],
      action: 'add',
    });
    expect(plan.add).toEqual(['a']);
    expect(plan.remove).toHaveLength(0);
    expect(plan.ignored).toBe(false);
  });

  it('reemplaza el voto anterior al elegir otra opción', () => {
    const plan = planPollVote({
      multi: false,
      optionId: 'b',
      currentOptionIds: ['a'],
      action: 'add',
    });
    expect(plan.add).toEqual(['b']);
    expect(plan.remove).toEqual(['a']);
  });

  it('ignora votar dos veces en la misma opción', () => {
    const plan = planPollVote({
      multi: false,
      optionId: 'a',
      currentOptionIds: ['a'],
      action: 'add',
    });
    expect(plan.ignored).toBe(true);
    expect(plan.reason).toContain('Ya votó');
  });

  it('retira el voto al desmarcar', () => {
    const plan = planPollVote({
      multi: false,
      optionId: 'a',
      currentOptionIds: ['a'],
      action: 'remove',
    });
    expect(plan.remove).toEqual(['a']);
    expect(plan.add).toHaveLength(0);
  });

  it('ignora retirar un voto inexistente', () => {
    const plan = planPollVote({
      multi: false,
      optionId: 'a',
      currentOptionIds: [],
      action: 'remove',
    });
    expect(plan.ignored).toBe(true);
  });
});

describe('planPollVote (voto múltiple)', () => {
  it('conserva los votos previos', () => {
    const plan = planPollVote({
      multi: true,
      optionId: 'b',
      currentOptionIds: ['a'],
      action: 'add',
    });
    expect(plan.add).toEqual(['b']);
    expect(plan.remove).toHaveLength(0);
  });

  it('ignora la opción ya votada', () => {
    const plan = planPollVote({
      multi: true,
      optionId: 'a',
      currentOptionIds: ['a'],
      action: 'add',
    });
    expect(plan.ignored).toBe(true);
  });

  it('permite retirar una opción sin tocar las demás', () => {
    const plan = planPollVote({
      multi: true,
      optionId: 'b',
      currentOptionIds: ['a', 'b'],
      action: 'remove',
    });
    expect(plan.remove).toEqual(['b']);
  });
});

describe('tallyVotes', () => {
  const options = [
    { id: 'a', label: 'Primera', position: 0 },
    { id: 'b', label: 'Segunda', position: 1 },
  ];

  it('cuenta los votos por opción', () => {
    const tally = tallyVotes(
      options,
      [
        { optionId: 'a', userId: 'u1' },
        { optionId: 'a', userId: 'u2' },
        { optionId: 'b', userId: 'u3' },
      ],
      false,
    );
    expect(tally[0]?.votes).toBe(2);
    expect(tally[1]?.votes).toBe(1);
  });

  it('calcula el porcentaje sobre votantes en modo único', () => {
    const tally = tallyVotes(
      options,
      [
        { optionId: 'a', userId: 'u1' },
        { optionId: 'b', userId: 'u2' },
      ],
      false,
    );
    expect(tally[0]?.percentage).toBe(50);
    expect(tally[1]?.percentage).toBe(50);
  });

  it('calcula el porcentaje sobre votos en modo múltiple', () => {
    const tally = tallyVotes(
      options,
      [
        { optionId: 'a', userId: 'u1' },
        { optionId: 'b', userId: 'u1' },
        { optionId: 'a', userId: 'u2' },
      ],
      true,
    );
    expect(tally[0]?.votes).toBe(2);
    expect(tally[0]?.percentage).toBe(67);
  });

  it('devuelve cero por ciento sin votos', () => {
    const tally = tallyVotes(options, [], false);
    expect(tally.every((entry) => entry.percentage === 0)).toBe(true);
  });

  it('respeta el orden de las opciones', () => {
    const tally = tallyVotes(
      [
        { id: 'b', label: 'Segunda', position: 1 },
        { id: 'a', label: 'Primera', position: 0 },
      ],
      [],
      false,
    );
    expect(tally.map((entry) => entry.optionId)).toEqual(['a', 'b']);
  });

  it('incluye opciones sin votos', () => {
    const tally = tallyVotes(options, [{ optionId: 'a', userId: 'u1' }], false);
    expect(tally[1]?.votes).toBe(0);
  });
});

describe('formatTally', () => {
  it('formatea el recuento', () => {
    const text = formatTally([{ optionId: 'a', label: 'Primera', votes: 2, percentage: 100 }]);
    expect(text).toBe('1. Primera — 2 votos (100%)');
  });

  it('usa singular con un voto', () => {
    const text = formatTally([{ optionId: 'a', label: 'Primera', votes: 1, percentage: 100 }]);
    expect(text).toContain('1 voto');
  });

  it('indica cuando no hay opciones', () => {
    expect(formatTally([])).toBe('Sin opciones.');
  });
});
