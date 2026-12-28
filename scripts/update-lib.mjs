import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const OFFICIAL_HTTPS_URL = /^https:\/\/github\.com\/jozeeh\/betterbot(?:\.git)?\/?$/i;
const OFFICIAL_SSH_URL = /^git@github\.com:jozeeh\/betterbot(?:\.git)?$/i;
const RELEASE_TAG = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export const UPDATE_STEP_NAMES = [
  'comprobar',
  'descargar',
  'cambiar versión',
  'instalar dependencias',
  'generar Prisma',
  'compilar',
];

export function isOfficialRepoUrl(url) {
  const value = String(url ?? '').trim();
  return OFFICIAL_HTTPS_URL.test(value) || OFFICIAL_SSH_URL.test(value);
}

export function isValidReleaseTag(tag) {
  return typeof tag === 'string' && RELEASE_TAG.test(tag);
}

export function normalizeReleaseTag(tag) {
  const trimmed = String(tag ?? '').trim();
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
}

export function createInitialState(tag, now = new Date().toISOString()) {
  return {
    status: 'running',
    tag,
    step: UPDATE_STEP_NAMES[0],
    steps: UPDATE_STEP_NAMES.map((name) => ({ name, status: 'pending', detail: '' })),
    message: 'Actualización en curso',
    startedAt: now,
    updatedAt: now,
    finishedAt: null,
  };
}

export function setStepState(state, name, status, detail, now = new Date().toISOString()) {
  return {
    ...state,
    step: name,
    steps: state.steps.map((step) =>
      step.name === name ? { ...step, status, detail: detail ?? '' } : step,
    ),
    updatedAt: now,
  };
}

export function finishState(state, status, message, now = new Date().toISOString()) {
  return {
    ...state,
    status,
    message,
    updatedAt: now,
    finishedAt: now,
  };
}

/** Escribe el estado en un archivo temporal y lo renombra para no dejarlo a medias. */
export function writeStateAtomic(filePath, state) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  writeFileSync(tmpPath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  renameSync(tmpPath, filePath);
}
