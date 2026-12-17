import { and, eq, sql } from 'drizzle-orm';
import { EXTRA_STUDENTS, buildExampleAttempts } from '@gpa/shared';
import { hashPassword } from '../auth';
import { connect } from './client';
import { runMigrations } from './migrate';
import { attempts, users } from './schema';
import { syncProcedures } from '../procedures';

/** Contraseña de las cuentas de ejemplo (solo desarrollo local; documentada en el README). */
export const DEMO_PASSWORD = 'GpaDemo-2026';
export const DEMO_ACCOUNTS = [
  { email: 'estudiante@gpa.example', name: 'Estudiante de ejemplo', role: 'student' as const },
  { email: 'instructor@gpa.example', name: 'Instructor de ejemplo', role: 'instructor' as const },
  { email: 'admin@gpa.example', name: 'Administración de ejemplo', role: 'admin' as const },
];
export async function seed(db = connect().db): Promise<{ users: number; attempts: number }> {
  await syncProcedures(db);
  const hash = await hashPassword(DEMO_PASSWORD);
  const unusable = await hashPassword(`sin-acceso-${Math.random()}-${Date.now()}`);
  const ids: Record<string, string> = {};
  // Solo se actualizan o crean las cuentas de ejemplo; nunca se borran usuarios.
  const upsert = async (email: string, set: { name: string; role: 'student' | 'instructor' | 'admin'; passwordHash?: string }) => {
    const [found] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
    if (found) {
      const [u] = await db.update(users).set({ ...set, isExample: true }).where(eq(users.id, found.id)).returning();
      return u;
    }
    const [u] = await db.insert(users).values({ email, ...set, passwordHash: set.passwordHash!, isExample: true }).returning();
    return u;
  };
  for (const a of DEMO_ACCOUNTS) ids[a.email] = (await upsert(a.email, { name: a.name, role: a.role, passwordHash: hash })).id;
  for (const s of EXTRA_STUDENTS) ids[s.email] = (await upsert(s.email, { name: s.name, role: 'student', passwordHash: unusable })).id;
  // Borra y recrea solo los intentos de ejemplo; los reales no se tocan.
  await db.delete(attempts).where(eq(attempts.isExample, true));

  const rows: (typeof attempts.$inferInsert)[] = buildExampleAttempts().map(({ personEmail, procedureId, mode, startedAt, completedAt, durationSeconds, ev, submission, actions }) => ({
    userId: ids[personEmail], procedureId, mode, status: 'completado' as const, startedAt, completedAt, durationSeconds, score: ev.score, accuracy: ev.accuracy, closure: ev.closure,
    stepsCompleted: ev.stepsCompleted, stepsTotal: ev.stepsTotal, errorCount: ev.errorCount, sequenceViolations: ev.sequenceViolations, helpUsed: ev.helpUsed, isExample: true,
    areasToImprove: ev.areasToImprove, feedback: ev.feedback, checks: ev.checks, submission: { submission, actions },
  }));
  const n = rows.length;
  if (rows.length) await db.insert(attempts).values(rows);
  return { users: DEMO_ACCOUNTS.length + EXTRA_STUDENTS.length, attempts: n };
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { db, pool } = connect();
  runMigrations(pool, () => {})
    .then(() => seed(db))
    .then((r) => { console.log(`seed: ${r.users} cuentas de ejemplo, ${r.attempts} intentos de ejemplo`); return pool.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
void and;
