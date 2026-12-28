'use server';

import { notFound, redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getSessionUser } from '@/lib/auth/session';
import { GITHUB_RELEASE_TAG } from '@/lib/update/check';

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
