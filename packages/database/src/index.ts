// Author: RAUSHAN KUMAR CHAUDHARY
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export * from './generated/prisma/client.js';
export { PrismaPg } from '@prisma/adapter-pg';
export * from './stored-secret.js';
export * from './retention.js';

/**
 * The connection every part of Servix opens. Times are kept without a zone and read as UTC, so the session
 * must be in UTC too: a server's PostgreSQL usually runs in the server's own zone, and what the database fills
 * in by itself (`DEFAULT CURRENT_TIMESTAMP`, `now()` in a query) would otherwise be hours off.
 */
export function pgAdapter(connectionString = process.env.DATABASE_URL): PrismaPg {
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  return new PrismaPg({ connectionString, options: '-c timezone=UTC' });
}

export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  return new PrismaClient({ adapter: pgAdapter(connectionString) });
}
