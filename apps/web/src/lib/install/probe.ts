import type { PrismaClient } from '@betterbot/db/client';
import type { DatabaseProbe } from '@betterbot/core/database';

type ProbeClient = {
  $connect(): Promise<void>;
  $disconnect(): Promise<void>;
  $queryRawUnsafe<T = unknown>(query: string): Promise<T>;
};

/**
 * Sondeo de conexión para el instalador. Crea un cliente Prisma temporal con la
 * URL indicada, de modo que se puede verificar una base de datos antes de
 * escribir la configuración definitiva de la instancia.
 */
export function probeDatabaseConnection(url: string): DatabaseProbe {
  let client: ProbeClient | null = null;

  async function load(): Promise<ProbeClient> {
    if (client) {
      return client;
    }
    const { prisma: base } = await import('@betterbot/db/client');
    const Constructor = base.constructor as new (options: {
      datasources: { db: { url: string } };
    }) => PrismaClient;
    client = new Constructor({ datasources: { db: { url } } }) as unknown as ProbeClient;
    return client;
  }

  return {
    async connect() {
      const instance = await load();
      await instance.$connect();
    },
    async disconnect() {
      if (client) {
        await client.$disconnect();
        client = null;
      }
    },
    async version() {
      const instance = await load();
      try {
        if (url.startsWith('file:')) {
          const rows = await instance.$queryRawUnsafe<Array<{ version: string }>>(
            'select sqlite_version() as version',
          );
          return `SQLite ${rows[0]?.version ?? ''}`.trim();
        }
        if (url.startsWith('mysql:')) {
          const rows = await instance.$queryRawUnsafe<Array<{ version: string }>>(
            'select version() as version',
          );
          return `MySQL ${rows[0]?.version ?? ''}`.trim();
        }
        const rows = await instance.$queryRawUnsafe<Array<{ version: string }>>(
          'select version() as version',
        );
        return rows[0]?.version;
      } catch {
        return undefined;
      }
    },
  };
}
