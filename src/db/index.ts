import { neon } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-http';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not defined in the environment variables.');
}

const isNeon = databaseUrl.includes('neon.tech');
const globalForDb = globalThis as unknown as { pgPool?: Pool };

function createDb(): ReturnType<typeof drizzleNeon> {
  if (isNeon) {
    const sql = neon(databaseUrl!);
    return drizzleNeon(sql);
  }
  const pool = globalForDb.pgPool ?? new Pool({ connectionString: databaseUrl });
  if (process.env.NODE_ENV !== 'production') {
    globalForDb.pgPool = pool;
  }
  const pgDb = drizzlePg(pool);
  (pgDb as unknown as { batch: (queries: readonly Promise<unknown>[]) => Promise<unknown[]> }).batch = async (
    queries
  ) => {
    const results: unknown[] = [];
    for (const q of queries) {
      results.push(await q);
    }
    return results;
  };
  return pgDb as unknown as ReturnType<typeof drizzleNeon>;
}

export const db = createDb();
