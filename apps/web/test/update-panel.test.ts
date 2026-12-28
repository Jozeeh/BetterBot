import { describe, expect, it } from 'vitest';
import {
  MAX_CONSECUTIVE_NULL_POLLS,
  RELOAD_AFTER_DONE_MS,
  RESTARTING_PANEL_MESSAGE,
  STARTING_UPDATE_MESSAGE,
  installedMessage,
  nextNullPollCount,
  panelStatusMessage,
  shouldReloadAfterDone,
  shouldStopPollingAfterNulls,
} from '../src/app/dashboard/update/panel-logic';
import type { UpdateState } from '../src/lib/update/state';

function makeState(status: UpdateState['status'], tag = 'v1.2.3'): UpdateState {
  return {
    status,
    tag,
    step: 'compilar',
    steps: [],
    message: 'Actualización en curso',
    startedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:01.000Z',
    finishedAt: status === 'running' ? null : '2026-01-01T00:00:02.000Z',
  };
}

describe('panel de actualizaciones', () => {
  it('muestra éxito sin recargar si el estado done ya venía al cargar', () => {
    const state = makeState('done');
    expect(panelStatusMessage(state, false, false)).toBe('Actualización instalada: v1.2.3');
    expect(panelStatusMessage(state, false, false)).toBe(installedMessage('v1.2.3'));
    expect(shouldReloadAfterDone('done', false)).toBe(false);
  });

  it('anuncia el reinicio y recarga si el done se observó durante el montaje', () => {
    const state = makeState('done');
    expect(panelStatusMessage(state, false, true)).toBe(RESTARTING_PANEL_MESSAGE);
    expect(shouldReloadAfterDone('done', true)).toBe(true);
    expect(shouldReloadAfterDone('running', true)).toBe(false);
    expect(shouldReloadAfterDone('error', true)).toBe(false);
    expect(shouldReloadAfterDone(null, true)).toBe(false);
  });

  it('muestra el mensaje de inicio al lanzar la actualización', () => {
    expect(panelStatusMessage(makeState('done'), true, false)).toBe(STARTING_UPDATE_MESSAGE);
    expect(panelStatusMessage(makeState('done'), true, true)).toBe(STARTING_UPDATE_MESSAGE);
    expect(panelStatusMessage(null, true, false)).toBe(STARTING_UPDATE_MESSAGE);
  });

  it('devuelve el mensaje del estado para estados en curso o con error', () => {
    expect(panelStatusMessage(makeState('running'), false, false)).toBe('Actualización en curso');
    expect(panelStatusMessage(makeState('error'), false, false)).toBe('Actualización en curso');
    expect(panelStatusMessage(null, false, false)).toBe('');
  });

  it('cuenta sondeos nulos consecutivos y para a los 5', () => {
    const state = makeState('running');
    expect(nextNullPollCount(0, null)).toBe(1);
    expect(nextNullPollCount(3, null)).toBe(4);
    expect(nextNullPollCount(4, state)).toBe(0);
    expect(shouldStopPollingAfterNulls(MAX_CONSECUTIVE_NULL_POLLS - 1)).toBe(false);
    expect(shouldStopPollingAfterNulls(MAX_CONSECUTIVE_NULL_POLLS)).toBe(true);
    expect(shouldStopPollingAfterNulls(MAX_CONSECUTIVE_NULL_POLLS + 1)).toBe(true);
    expect(MAX_CONSECUTIVE_NULL_POLLS).toBe(5);
    expect(RELOAD_AFTER_DONE_MS).toBe(4000);
  });
});
