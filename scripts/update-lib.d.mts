export const UPDATE_STEP_NAMES: string[];

export interface UpdateStep {
  name: string;
  status: 'pending' | 'running' | 'done' | 'error';
  detail: string;
}

export interface UpdateState {
  status: 'running' | 'done' | 'error';
  tag: string;
  step: string;
  steps: UpdateStep[];
  message: string;
  startedAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export function isOfficialRepoUrl(url: string): boolean;
export function isValidReleaseTag(tag: string): boolean;
export function normalizeReleaseTag(tag: string): string;
export function createInitialState(tag: string, now?: string): UpdateState;
export function setStepState(
  state: UpdateState,
  name: string,
  status: UpdateStep['status'],
  detail: string,
  now?: string,
): UpdateState;
export function finishState(
  state: UpdateState,
  status: UpdateState['status'],
  message: string,
  now?: string,
): UpdateState;
export function writeStateAtomic(filePath: string, state: UpdateState): void;
