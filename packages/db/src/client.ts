import { PrismaClient as PostgresClient } from '../generated/postgresql/index.js';
import { PrismaClient as MysqlClient } from '../generated/mysql/index.js';
import { PrismaClient as SqliteClient } from '../generated/sqlite/index.js';
import { isAbsolute, resolve } from 'node:path';

export type PrismaClient = InstanceType<typeof PostgresClient>;
export type DatabaseProvider = 'postgresql' | 'mysql' | 'sqlite';

/**
 * Prisma resuelve las rutas relativas de SQLite respecto al cliente generado.
 * Se convierten a absolutas para que el archivo sea el mismo para todos los
 * procesos (web, bot y worker) sin depender del directorio de ejecución.
 */
export function normalizeDatabaseUrl(provider: DatabaseProvider, url: string): string {
  if (provider !== 'sqlite' || !url.startsWith('file:')) {
    return url;
  }

  const path = url.slice('file:'.length);
  if (isAbsolute(path)) {
    return url;
  }
  return `file:${resolve(process.cwd(), path)}`;
}

declare global {
  // eslint-disable-next-line no-var
  var __betterbotPrisma: PrismaClient | undefined;
}

function resolveProvider(): DatabaseProvider {
  const provider = process.env.DATABASE_PROVIDER ?? 'postgresql';
  if (provider !== 'postgresql' && provider !== 'mysql' && provider !== 'sqlite') {
    throw new Error(`Proveedor de base de datos no soportado: ${provider}`);
  }
  return provider;
}

function createClient(): PrismaClient {
  const log =
    process.env.NODE_ENV === 'development'
      ? [
          { emit: 'event' as const, level: 'warn' as const },
          { emit: 'event' as const, level: 'error' as const },
        ]
      : [{ emit: 'event' as const, level: 'error' as const }];

  const provider = resolveProvider();
  const rawUrl = process.env.DATABASE_URL;
  const options = {
    log,
    ...(rawUrl ? { datasources: { db: { url: normalizeDatabaseUrl(provider, rawUrl) } } } : {}),
  };

  switch (provider) {
    case 'sqlite':
      return new SqliteClient(options) as unknown as PrismaClient;
    case 'mysql':
      return new MysqlClient(options) as unknown as PrismaClient;
    default:
      return new PostgresClient(options) as unknown as PrismaClient;
  }
}

export const prisma: PrismaClient = global.__betterbotPrisma ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  global.__betterbotPrisma = prisma;
}

export function getDatabaseProvider(): DatabaseProvider {
  return resolveProvider();
}

export async function disconnect(): Promise<void> {
  await prisma.$disconnect();
}
