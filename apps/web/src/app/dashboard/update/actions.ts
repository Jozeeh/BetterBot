'use server';

import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { notFound, redirect } from 'next/navigation';
import { resolve } from 'node:path';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getSessionUser } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { workspaceRoot } from '@/lib/paths';
import { GITHUB_RELEASE_TAG, getUpdateStatus } from '@/lib/update/check';
import { detectDeployment, isValidReleaseTag, normalizeReleaseTag } from '@/lib/update/deployment';
import { readUpdateState, updateDataDir, updateLogPath } from '@/lib/update/state';

/** Invalida la release cacheada y recarga la página de actualizaciones. */
export async function refreshUpdateStatus(): Promise<void> {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (!user.isInstanceAdmin) {
    notFound();
  }

  revalidateTag(GITHUB_RELEASE_TAG, { expire: 0 });
  revalidatePath('/dashboard/update');
  redirect('/dashboard/update');
}

/**
 * Lanza el script de actualización en segundo plano si el despliegue lo
 * permite y hay una release más reciente válida.
 */
export async function startUpdate(
  // Firma que exige useActionState; el servidor no usa estos argumentos.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _previousState: { ok: boolean; error?: string } | null,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (!user.isInstanceAdmin) {
    notFound();
  }

  const deployment = await detectDeployment();
  if (deployment.mode !== 'git' || !deployment.clean || !deployment.canUpdate) {
    return { ok: false, error: 'No se puede actualizar automáticamente desde aquí' };
  }

  const currentState = await readUpdateState();
  if (currentState?.status === 'running') {
    return { ok: false, error: 'Ya hay una actualización en curso' };
  }

  const status = await getUpdateStatus();
  if (status.error) {
    return { ok: false, error: `No se pudo comprobar la última release: ${status.error}` };
  }
  if (!status.release || !status.updateAvailable) {
    return { ok: false, error: 'No hay una versión nueva disponible' };
  }
  if (!isValidReleaseTag(status.release.tagName)) {
    return { ok: false, error: 'La etiqueta de la versión publicada no es válida' };
  }

  const tag = normalizeReleaseTag(status.release.tagName);
  const repoRoot = workspaceRoot();
  const scriptPath = resolve(repoRoot, 'scripts', 'update.mjs');
  if (!existsSync(scriptPath)) {
    return { ok: false, error: 'No se encontró el script de actualización' };
  }

  const dataDir = updateDataDir();
  mkdirSync(dataDir, { recursive: true });
  let logFd: number | null = null;
  try {
    logFd = openSync(updateLogPath(), 'a');
    const child = spawn(process.execPath, [scriptPath, tag], {
      cwd: repoRoot,
      detached: true,
      stdio: ['ignore', logFd, logFd],
      env: process.env,
    });
    child.unref();
  } catch {
    return { ok: false, error: 'No se pudo iniciar la actualización' };
  } finally {
    if (logFd !== null) {
      try {
        closeSync(logFd);
      } catch {
        // El descriptor ya está cerrado.
      }
    }
  }

  await recordAudit({ userId: user.id, action: 'instance.update.start', target: tag });
  return { ok: true };
}
