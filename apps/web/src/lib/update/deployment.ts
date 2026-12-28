import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { workspaceRoot } from '../paths';

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 5000;

export type DeploymentMode = 'git' | 'docker' | 'manual' | 'dev';

export interface DeploymentInfo {
  mode: DeploymentMode;
  canUpdate: boolean;
  reason: string;
  clean: boolean;
  currentRef: string | null;
  remoteUrl: string | null;
}

const OFFICIAL_HTTPS_URL = /^https:\/\/github\.com\/jozeeh\/betterbot(?:\.git)?\/?$/i;
const OFFICIAL_SSH_URL = /^git@github\.com:jozeeh\/betterbot(?:\.git)?$/i;
const RELEASE_TAG = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** Comprueba si la URL corresponde al repositorio oficial de BetterBot. */
export function isOfficialRepoUrl(url: string): boolean {
  const value = url.trim();
  return OFFICIAL_HTTPS_URL.test(value) || OFFICIAL_SSH_URL.test(value);
}

/** Valida una etiqueta de release semver simple (con prefijo v opcional). */
export function isValidReleaseTag(tag: string): boolean {
  return RELEASE_TAG.test(tag);
}

/** Añade el prefijo v si la etiqueta no lo trae. */
export function normalizeReleaseTag(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
}

async function runGit(args: string[], cwd: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 1024 * 1024,
    });
    return stdout.trim();
  } catch {
    return null;
  }
}

/**
 * Detecta cómo está desplegada la instancia y si se puede actualizar desde el
 * panel. Los comandos git se ejecutan con argumentos separados y con timeout.
 */
export async function detectDeployment(): Promise<DeploymentInfo> {
  if (process.env.NODE_ENV !== 'production') {
    return {
      mode: 'dev',
      canUpdate: false,
      reason: 'La actualización automática no está disponible en desarrollo',
      clean: false,
      currentRef: null,
      remoteUrl: null,
    };
  }

  if (existsSync('/.dockerenv') || process.env.BETTERBOT_DEPLOY === 'docker') {
    return {
      mode: 'docker',
      canUpdate: false,
      reason: 'La instancia se ejecuta en Docker; usa docker compose pull && docker compose up -d',
      clean: false,
      currentRef: null,
      remoteUrl: null,
    };
  }

  const root = workspaceRoot();
  const hasGit = existsSync(resolve(root, '.git'));
  const hasLockfile = existsSync(resolve(root, 'pnpm-lock.yaml'));
  const hasStartScript = existsSync(resolve(root, 'apps', 'web', 'scripts', 'start.mjs'));

  if (hasGit && hasLockfile && hasStartScript) {
    const remoteUrl = await runGit(['remote', 'get-url', 'origin'], root);
    if (remoteUrl && isOfficialRepoUrl(remoteUrl)) {
      const status = await runGit(['status', '--porcelain'], root);
      const clean = status !== null && status.length === 0;
      const currentRef = await runGit(['rev-parse', '--short', 'HEAD'], root);
      return {
        mode: 'git',
        canUpdate: clean,
        reason: clean
          ? 'Checkout git oficial limpio; se puede actualizar desde el panel'
          : 'Hay cambios locales sin confirmar en el repositorio',
        clean,
        currentRef,
        remoteUrl,
      };
    }
  }

  return {
    mode: 'manual',
    canUpdate: false,
    reason:
      'La actualización automática solo está disponible en un checkout git oficial de BetterBot',
    clean: false,
    currentRef: null,
    remoteUrl: null,
  };
}
