import { PrismaClient as PostgresClient } from '../generated/postgresql/index';
import { PrismaClient as MysqlClient } from '../generated/mysql/index';
import { PrismaClient as SqliteClient } from '../generated/sqlite/index';
import { isAbsolute, resolve } from 'node:path';
import { loadRuntimeEnv, reloadRuntimeEnv } from './env';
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

function resolveProvider(): DatabaseProvider {
  const provider = process.env.DATABASE_PROVIDER ?? 'postgresql';
  if (provider !== 'postgresql' && provider !== 'mysql' && provider !== 'sqlite') {
    throw new Error(`Proveedor de base de datos no soportado: ${provider}`);
  }
  return provider;
}

function createClient(): PrismaClient {
  loadRuntimeEnv();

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

let instance: PrismaClient | null = null;

function getInstance(): PrismaClient {
  if (!instance) {
    instance = createClient();
  }
  return instance;
}

/**
 * El cliente se crea de forma perezosa para que la primera petición tras la
 * instalación use la configuración recién escrita en .env.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property, receiver) {
    const client = getInstance();
    const value = Reflect.get(client, property, receiver);
    return typeof value === 'function' ? value.bind(client) : value;
  },
  has(_target, property) {
    return property in getInstance();
  },
});

/**
 * Descarta el cliente actual para que la siguiente operación vuelva a leer la
 * configuración. Se usa al finalizar la instalación.
 */
export async function resetPrismaClient(): Promise<void> {
  if (instance) {
    await instance.$disconnect().catch(() => undefined);
    instance = null;
  }
  reloadRuntimeEnv();
}

export function getDatabaseProvider(): DatabaseProvider {
  loadRuntimeEnv();
  return resolveProvider();
}

export async function disconnect(): Promise<void> {
  if (instance) {
    await instance.$disconnect();
    instance = null;
  }
}
