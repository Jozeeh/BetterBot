import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { resolveFromRoot } from '../paths';

const DATA_DIR = resolveFromRoot(process.env.DATA_DIR ?? 'data');
const INSTALL_LOCK = resolve(DATA_DIR, 'install.lock');
const INSTALL_STATE = resolve(DATA_DIR, 'install-state.json');

export type InstallStep =
  | 'language'
  | 'database'
  | 'account'
  | 'instance'
  | 'integrations'
  | 'bot'
  | 'summary';

export interface InstallState {
  step: InstallStep;
  completed: boolean;
  startedAt: string;
  updatedAt: string;
  language?: 'es' | 'en';
  database?: {
    provider: 'postgresql' | 'mysql' | 'sqlite';
    url: string;
  };
  account?: {
    email: string;
    username: string;
  };
  passwordHash?: string;
  totpRequested?: boolean;
  instance?: {
    name: string;
    url: string;
    timezone: string;
    mode: 'lite' | 'scale';
    storage?: 'local' | 's3';
    smtp?: {
      host: string;
      port: number;
      user: string;
      from: string;
    };
  };
  integrations?: {
    twitch?: boolean;
    youtube?: boolean;
  };
  pendingSecrets?: {
    twitchClientId?: string;
    twitchClientSecret?: string;
    youtubeApiKey?: string;
    botToken?: string;
    botPublicKey?: string;
    botClientSecret?: string;
  };
  bot?: {
    name: string;
    appId: string;
  };
}

export function dataDirectory(): string {
  return DATA_DIR;
}

export function installLockPath(): string {
  return INSTALL_LOCK;
}

export async function isInstalled(): Promise<boolean> {
  return existsSync(INSTALL_LOCK);
}

export async function readInstallState(): Promise<InstallState | null> {
  if (!existsSync(INSTALL_STATE)) {
    return null;
  }
  try {
    const raw = await readFile(INSTALL_STATE, 'utf8');
    return JSON.parse(raw) as InstallState;
  } catch {
    return null;
  }
}

export async function writeInstallState(state: InstallState): Promise<void> {
  await mkdir(dirname(INSTALL_STATE), { recursive: true });
  await writeFile(INSTALL_STATE, JSON.stringify(state, null, 2), 'utf8');
}

export async function startInstallState(): Promise<InstallState> {
  const existing = await readInstallState();
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const state: InstallState = {
    step: 'language',
    completed: false,
    startedAt: now,
    updatedAt: now,
  };
  await writeInstallState(state);
  return state;
}

export async function lockInstall(): Promise<void> {
  await mkdir(dirname(INSTALL_LOCK), { recursive: true });
  await writeFile(INSTALL_LOCK, new Date().toISOString(), 'utf8');
}

export async function unlockInstall(): Promise<void> {
  await rm(INSTALL_LOCK, { force: true });
  await rm(INSTALL_STATE, { force: true });
}
