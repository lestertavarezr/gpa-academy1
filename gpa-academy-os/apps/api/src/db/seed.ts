import { and, eq, sql } from 'drizzle-orm';
import { FLAP_CATALOG, SUTURE_CATALOG, SUTURE_SPECS, effectiveKnot, evaluateAttempt, getFlapModel, referenceSubmission, effectiveParams, type Mode, type SessionAction } from '@gpa/shared';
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
/** Estudiantes de ejemplo extra para la vista de cohorte: no tienen contraseña utilizable. */
const EXTRA_STUDENTS = [
  { email: 'ana.ejemplo@gpa.example', name: 'Ana (ejemplo)', skill: 0.9 },
  { email: 'luis.ejemplo@gpa.example', name: 'Luis (ejemplo)', skill: 0.55 },
  { email: 'marta.ejemplo@gpa.example', name: 'Marta (ejemplo)', skill: 0.3 },
];

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

/** Entrega de ejemplo: la figura de referencia con ruido determinista según la destreza. */
function exampleSubmission(id: string, mode: Mode, skill: number, rand: () => number) {
  const noise = (1 - skill) * 6;
  const j = () => (rand() - 0.5) * 2 * noise;
  if (getFlapModel(id)) {
    const m = getFlapModel(id)!;
    const params = effectiveParams(id, mode);
    return { marks: m.referenceMarks(params).map((p) => ({ x: p.x + j(), y: p.y + j() })), params };
  }
  const spec = SUTURE_SPECS[id];
  const ref = referenceSubmission(spec, effectiveKnot(spec, mode));
  const k = skill > 0.5 ? ref.knot : ref.knot.map((t, i) => (i === 1 && rand() > skill ? { ...t, dir: t.dir } : t));
  return {
    ...ref,
    passes: ref.passes.map((p) => ({ ...p, entry: { x: p.entry.x + j(), y: p.entry.y + j() / 2 }, exit: { x: p.exit.x + j(), y: p.exit.y + j() / 2 }, depth: Math.max(0.5, p.depth + j() / 3), angle: Math.min(90, Math.max(10, p.angle + j() * 2)) })),
    approach: ref.approach === null ? null : ref.approach + j() / 2,
    knot: k,
  };
}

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

  const interactive = [...FLAP_CATALOG, ...SUTURE_CATALOG].filter((p) => p.interactive).map((p) => p.id);
  const people = [{ email: 'estudiante@gpa.example', skill: 0.75 }, ...EXTRA_STUDENTS.map((s) => ({ email: s.email, skill: s.skill }))];
  const modes: Mode[] = ['guiado', 'practica', 'evaluacion'];
  const rows: (typeof attempts.$inferInsert)[] = [];
  const full: SessionAction[] = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }];
  let n = 0;
  for (const [pi, person] of people.entries()) {
    const rand = rng(1234 + pi * 77);
    const count = 10 + pi * 2;
    for (let i = 0; i < count; i++) {
      const pid = interactive[Math.floor(rand() * interactive.length)];
      const mode = modes[Math.floor(rand() * 3)];
      const skill = Math.min(1, Math.max(0.1, person.skill + (i / count) * 0.15 + (rand() - 0.5) * 0.2));
      const sub = exampleSubmission(pid, mode, skill, rand);
      const actions = rand() < 0.2 ? full.slice(1) : rand() < 0.3 ? [...full.slice(0, 1), { t: 'ayuda' } as SessionAction, ...full.slice(1)] : full;
      const ev = evaluateAttempt(pid, mode, sub, actions);
      const started = new Date(Date.now() - (count - i) * 36 * 3600_000 - Math.floor(rand() * 3600_000));
      const duration = 90 + Math.floor(rand() * 600);
      rows.push({ userId: ids[person.email], procedureId: pid, mode, status: 'completado', startedAt: started, completedAt: new Date(started.getTime() + duration * 1000), durationSeconds: duration, score: ev.score, accuracy: ev.accuracy, closure: ev.closure, stepsCompleted: ev.stepsCompleted, stepsTotal: ev.stepsTotal, errorCount: ev.errorCount, sequenceViolations: ev.sequenceViolations, helpUsed: ev.helpUsed, isExample: true, areasToImprove: ev.areasToImprove, feedback: ev.feedback, checks: ev.checks, submission: { submission: sub, actions } });
      n++;
    }
  }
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
