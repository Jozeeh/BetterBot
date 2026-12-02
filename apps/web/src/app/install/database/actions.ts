'use server';

import { buildConnectionString, checkConnection } from '@betterbot/core/database';
import { resolveFromRoot } from '@/lib/paths';
import { isInstalled } from '@/lib/install/state';
import type { TestConnectionInput, TestConnectionResult } from '@/lib/install/types';

export async function testConnectionAction(
  input: TestConnectionInput,
): Promise<TestConnectionResult> {
  if (await isInstalled()) {
    return { ok: false, message: 'La instancia ya está instalada' };
  }

  try {
    if (
      input.provider !== 'sqlite' &&
      input.provider !== 'postgresql' &&
      input.provider !== 'mysql'
    ) {
      return { ok: false, message: 'Proveedor no soportado' };
    }

    const url = buildConnectionString({
      provider: input.provider,
      database:
        input.provider === 'sqlite' ? resolveFromRoot(input.path ?? '') : (input.name ?? ''),
      host: input.host,
      port: input.port ? Number.parseInt(input.port, 10) : undefined,
      user: input.user,
      password: input.password,
      schema: input.schema,
      ssl: input.ssl,
    });

    const { probeDatabaseConnection } = await import('@/lib/install/probe');
    const result = await checkConnection(probeDatabaseConnection(url));
    return { ok: result.ok, message: result.message };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Error desconocido',
    };
  }
}
