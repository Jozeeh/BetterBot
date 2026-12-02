import { PrismaClient } from '../generated/client/index.js';

export { PrismaClient };

declare global {
  // eslint-disable-next-line no-var
  var __betterbotPrisma: PrismaClient | undefined;
}

export type DatabaseProvider = 'postgresql' | 'mysql' | 'sqlite';

function createClient(): PrismaClient {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? [
            { emit: 'event', level: 'warn' },
            { emit: 'event', level: 'error' },
          ]
        : [{ emit: 'event', level: 'error' }],
  });
}

export const prisma: PrismaClient = global.__betterbotPrisma ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  global.__betterbotPrisma = prisma;
}

export function getDatabaseProvider(): DatabaseProvider {
  const provider = process.env.DATABASE_PROVIDER ?? 'postgresql';
  if (provider !== 'postgresql' && provider !== 'mysql' && provider !== 'sqlite') {
    throw new Error(`Proveedor de base de datos no soportado: ${provider}`);
  }
  return provider;
}

export async function disconnect(): Promise<void> {
  await prisma.$disconnect();
}
