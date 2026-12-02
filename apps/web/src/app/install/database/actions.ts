'use server';

import { buildConnectionString, checkConnection } from '@betterbot/core/database';

export interface TestConnectionInput {
  provider: string;
  path?: string;
  host?: string;
  port?: string;
  name?: string;
  user?: string;
  password?: string;
  schema?: string;
  ssl?: boolean;
}

export async function testConnectionAction(
  input: TestConnectionInput,
): Promise<{ ok: boolean; message: string }> {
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
      database: input.provider === 'sqlite' ? (input.path ?? '') : (input.name ?? ''),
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
