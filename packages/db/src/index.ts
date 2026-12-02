export { prisma, disconnect, getDatabaseProvider, normalizeDatabaseUrl } from './client.js';
export type { DatabaseProvider, PrismaClient } from './client.js';
export { scope } from './scope.js';
export type { Scope } from './scope.js';
export { Prisma } from '../generated/postgresql/index.js';
export type * from '../generated/postgresql/index.js';
