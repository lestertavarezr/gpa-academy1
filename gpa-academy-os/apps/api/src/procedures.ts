import { sql } from 'drizzle-orm';
import { LIBRARY } from '@gpa/shared';
import type { Db } from './db/client';
import { procedures } from './db/schema';

/** Copia el catálogo versionado de packages/shared a la tabla procedures (para la clave foránea). */
export async function syncProcedures(db: Db): Promise<number> {
  const rows = LIBRARY.map((e) => ({ id: e.id, module: e.module, name: e.name, reviewStatus: e.revisionExperto, summary: e.summary }));
  await db.insert(procedures).values(rows).onConflictDoUpdate({
    target: procedures.id,
    set: { module: sql`excluded.module`, name: sql`excluded.name`, reviewStatus: sql`excluded.review_status`, summary: sql`excluded.summary`, updatedAt: sql`now()` },
  });
  return rows.length;
}
