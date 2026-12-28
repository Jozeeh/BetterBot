import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { resolveFromRoot } from '../paths';

export type UpdateStepStatus = 'pending' | 'running' | 'done' | 'error';

export interface UpdateStepState {
  name: string;
  status: UpdateStepStatus;
  detail: string;
}

export interface UpdateState {
  status: 'running' | 'done' | 'error';
  tag: string;
  step: string;
  steps: UpdateStepState[];
  message: string;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export function updateDataDir(): string {
  return resolveFromRoot(process.env.DATA_DIR ?? 'data');
}

export function updateStatePath(): string {
  return resolve(updateDataDir(), 'update-state.json');
}

export function updateLogPath(): string {
  return resolve(updateDataDir(), 'update.log');
}

function isUpdateState(value: unknown): value is UpdateState {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const state = value as Partial<UpdateState>;
  return (
    (state.status === 'running' || state.status === 'done' || state.status === 'error') &&
    typeof state.tag === 'string' &&
    typeof state.step === 'string' &&
    typeof state.message === 'string' &&
    Array.isArray(state.steps)
  );
}

export async function readUpdateState(): Promise<UpdateState | null> {
  try {
    const raw = await readFile(updateStatePath(), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    return isUpdateState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function readUpdateLogTail(maxLines = 20): Promise<string[]> {
  try {
    const raw = await readFile(updateLogPath(), 'utf8');
    const lines = raw.split(/\r?\n/).filter((line) => line.length > 0);
    return lines.slice(-maxLines);
  } catch {
    return [];
  }
}
