import type { UpdateState } from '@/lib/update/state';

export const STARTING_UPDATE_MESSAGE = 'Iniciando actualización...';
export const RESTARTING_PANEL_MESSAGE = 'Actualización instalada. Reiniciando el panel…';
export const MAX_CONSECUTIVE_NULL_POLLS = 5;
export const RELOAD_AFTER_DONE_MS = 4000;

export function installedMessage(tag: string): string {
  return `Actualización instalada: ${tag}`;
}

/**
 * Mensaje visible del estado de actualización. Un estado `done` que ya venía
 * del servidor al cargar la página se muestra como éxito sin programar recarga;
 * solo se anuncia el reinicio si el `done` se observó durante este montaje.
 */
export function panelStatusMessage(
  state: UpdateState | null,
  starting: boolean,
  finishedHere: boolean,
): string {
  if (starting) {
    return STARTING_UPDATE_MESSAGE;
  }
  if (!state) {
    return '';
  }
  if (state.status === 'done') {
    return finishedHere ? RESTARTING_PANEL_MESSAGE : installedMessage(state.tag);
  }
  return state.message;
}

/** Solo recarga si el estado `done` se observó tras iniciar la actualización en esta montura. */
export function shouldReloadAfterDone(
  status: UpdateState['status'] | null,
  finishedHere: boolean,
): boolean {
  return status === 'done' && finishedHere;
}

export function nextNullPollCount(previous: number, received: UpdateState | null): number {
  return received === null ? previous + 1 : 0;
}

export function shouldStopPollingAfterNulls(count: number): boolean {
  return count >= MAX_CONSECUTIVE_NULL_POLLS;
}
