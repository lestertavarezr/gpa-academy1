import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export const DEFAULT_DATABASE_URL = 'postgres://gpa:gpa_local_dev@127.0.0.1:54329/gpa_academy';
export type Db = NodePgDatabase<typeof schema>;

export function connect(url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL): { db: Db; pool: pg.Pool } {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  return { db: drizzle(pool, { schema }), pool };
}
