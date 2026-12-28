import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  UPDATE_STEP_NAMES,
  createInitialState,
  finishState,
  isOfficialRepoUrl,
  isValidReleaseTag,
  normalizeReleaseTag,
  setStepState,
  writeStateAtomic,
} from '../../../scripts/update-lib.mjs';

describe('lógica pura del actualizador', () => {
  it('valida URLs oficiales y etiquetas', () => {
    expect(isOfficialRepoUrl('https://github.com/Jozeeh/BetterBot.git')).toBe(true);
    expect(isOfficialRepoUrl('git@github.com:Jozeeh/BetterBot.git')).toBe(true);
    expect(isOfficialRepoUrl('https://github.com/otro/BetterBot')).toBe(false);
    expect(isValidReleaseTag('v1.2.3')).toBe(true);
    expect(isValidReleaseTag('1.2.3-beta.1')).toBe(true);
    expect(isValidReleaseTag('1.2')).toBe(false);
    expect(normalizeReleaseTag('1.2.3')).toBe('v1.2.3');
  });

  it('construye el estado inicial con todos los pasos pendientes', () => {
    const state = createInitialState('v1.2.3', '2026-01-01T00:00:00.000Z');
    expect(state).toMatchObject({
      status: 'running',
      tag: 'v1.2.3',
      step: 'comprobar',
      message: 'Actualización en curso',
      startedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      finishedAt: null,
    });
    expect(state.steps.map((step) => step.name)).toEqual(UPDATE_STEP_NAMES);
    expect(state.steps.every((step) => step.status === 'pending')).toBe(true);
  });

  it('marca pasos y cierra el estado', () => {
    const initial = createInitialState('v1.2.3', '2026-01-01T00:00:00.000Z');
    const running = setStepState(
      initial,
      'comprobar',
      'running',
      'Comprobando…',
      '2026-01-01T00:00:01.000Z',
    );
    expect(running.steps[0]).toMatchObject({
      name: 'comprobar',
      status: 'running',
      detail: 'Comprobando…',
    });

    const done = setStepState(running, 'comprobar', 'done', 'OK', '2026-01-01T00:00:02.000Z');
    const finished = finishState(done, 'done', 'Listo', '2026-01-01T00:00:03.000Z');
    expect(finished.status).toBe('done');
    expect(finished.message).toBe('Listo');
    expect(finished.finishedAt).toBe('2026-01-01T00:00:03.000Z');
  });

  it('escribe el estado de forma atómica', () => {
    const dir = mkdtempSync(join(tmpdir(), 'betterbot-update-'));
    try {
      const file = join(dir, 'update-state.json');
      const state = createInitialState('v1.2.3', '2026-01-01T00:00:00.000Z');
      writeStateAtomic(file, state);
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(state);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
