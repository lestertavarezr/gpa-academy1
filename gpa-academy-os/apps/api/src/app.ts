import { and, desc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { EDUCATIONAL_NOTICE, LIBRARY, LIBRARY_BY_ID, MODES, evaluateAttempt, moduleOf, sanitizeActions, type Mode } from '@gpa/shared';
import { clientIp, createSession, destroySession, hashPassword, publicUser, rateLimiter, requireAuth, requireRole, verifyPassword, DUMMY_HASH, type Env } from './auth';
import { computeAnalytics, MAX_ATTEMPT_SECONDS, type AttemptRow } from './analytics';
import type { Db } from './db/client';
import { attempts, users } from './db/schema';

export interface AppDeps { db: Db; secureCookies?: boolean; rateLimitPerMinute?: number }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

async function body(c: { req: { json: () => Promise<unknown>; header: (n: string) => string | undefined } }): Promise<Record<string, unknown> | null> {
  if (!(c.req.header('content-type') ?? '').includes('application/json')) return null;
  try { const b = await c.req.json(); return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : null; } catch { return null; }
}

export function createApp({ db, secureCookies = process.env.NODE_ENV === 'production', rateLimitPerMinute = 25 }: AppDeps) {
  const app = new Hono<Env>();
  const limit = rateLimiter(rateLimitPerMinute);
  const auth = requireAuth(db);

  // Las entregas de intentos pesan unos pocos KB: 512 KB es de sobra y corta cuerpos abusivos.
  app.use('/api/*', bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: 'La solicitud es demasiado grande.' }, 413) }));
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'same-origin');
  });
  app.onError((e, c) => { console.error(e); return c.json({ error: 'Error interno del servidor.' }, 500); });

  app.get('/api/health', async (c) => {
    try { await db.execute(sql`select 1`); return c.json({ ok: true, db: true }); } catch { return c.json({ ok: false, db: false }, 503); }
  });

  // ---- Autenticación ----
  app.post('/api/auth/register', async (c) => {
    if (!limit(clientIp(c))) return c.json({ error: 'Demasiados intentos. Espera un minuto.' }, 429);
    const b = await body(c);
    if (!b) return c.json({ error: 'Solicitud no válida.' }, 400);
    const name = String(b.name ?? '').trim(), email = String(b.email ?? '').trim().toLowerCase(), password = String(b.password ?? '');
    if (name.length < 2 || name.length > 120) return c.json({ error: 'Escribe tu nombre (2 a 120 caracteres).' }, 400);
    if (!EMAIL.test(email) || email.length > 200) return c.json({ error: 'El correo no es válido.' }, 400);
    if (password.length < 8) return c.json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, 400);
    // bcrypt solo usa los primeros 72 bytes: se rechaza en vez de truncar en silencio.
    if (Buffer.byteLength(password, 'utf8') > 72) return c.json({ error: 'La contraseña es demasiado larga (máximo 72 bytes, unos 70 caracteres).' }, 400);
    const exists = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
    if (exists.length) return c.json({ error: 'Ya existe una cuenta con ese correo.' }, 409);
    // El alta pública solo crea estudiantes, aunque el cliente envíe otro rol.
    const [u] = await db.insert(users).values({ name, email, passwordHash: await hashPassword(password), role: 'student', isExample: false }).returning();
    await createSession(db, u.id, c, secureCookies);
    return c.json({ user: publicUser(u) }, 201);
  });

  app.post('/api/auth/login', async (c) => {
    if (!limit(clientIp(c))) return c.json({ error: 'Demasiados intentos. Espera un minuto.' }, 429);
    const b = await body(c);
    if (!b) return c.json({ error: 'Solicitud no válida.' }, 400);
    const email = String(b.email ?? '').trim().toLowerCase(), password = String(b.password ?? '');
    const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
    const ok = await verifyPassword(password, u?.passwordHash ?? DUMMY_HASH);
    if (!u || !ok) return c.json({ error: 'Correo o contraseña incorrectos.' }, 401);
    await createSession(db, u.id, c, secureCookies);
    return c.json({ user: publicUser(u) });
  });

  app.post('/api/auth/logout', async (c) => { await destroySession(db, c); return c.json({ ok: true }); });
  app.get('/api/auth/me', auth, (c) => c.json({ user: publicUser(c.get('user')) }));

  // ---- Catálogo (la fuente es packages/shared) ----
  app.get('/api/procedures', auth, (c) =>
    c.json({ notice: EDUCATIONAL_NOTICE, procedures: LIBRARY.map(({ description: _d, steps: _s, notes: _n, references: _r, ...card }) => card) }));
  app.get('/api/procedures/:id', auth, (c) => {
    const e = LIBRARY_BY_ID[c.req.param('id')];
    return e ? c.json({ notice: EDUCATIONAL_NOTICE, procedure: e }) : c.json({ error: 'Técnica no encontrada.' }, 404);
  });

  // ---- Intentos ----
  app.post('/api/attempts', auth, async (c) => {
    const b = await body(c);
    if (!b) return c.json({ error: 'Solicitud no válida.' }, 400);
    const procedureId = String(b.procedureId ?? ''), mode = String(b.mode ?? '');
    if (!(MODES as string[]).includes(mode)) return c.json({ error: 'Modo no válido.' }, 400);
    if (!LIBRARY_BY_ID[procedureId]) return c.json({ error: 'Técnica no encontrada.' }, 404);
    if (!moduleOf(procedureId)) return c.json({ error: 'Esta técnica es solo de catálogo y no tiene simulador.' }, 422);
    const [a] = await db.insert(attempts).values({ userId: c.get('user').id, procedureId, mode: mode as Mode, isExample: false }).returning();
    return c.json({ attempt: { id: a.id, procedureId, mode, startedAt: a.startedAt, status: a.status } }, 201);
  });

  app.post('/api/attempts/:id/complete', auth, async (c) => {
    const id = c.req.param('id');
    if (!isUuid(id)) return c.json({ error: 'Intento no encontrado.' }, 404);
    const [a] = await db.select().from(attempts).where(and(eq(attempts.id, id), eq(attempts.userId, c.get('user').id))).limit(1);
    if (!a) return c.json({ error: 'Intento no encontrado.' }, 404);
    if (a.status === 'completado') return c.json({ error: 'Este intento ya se guardó.' }, 409);
    const b = await body(c);
    if (!b) return c.json({ error: 'Solicitud no válida.' }, 400);
    const actions = sanitizeActions(b.actions);
    // El servidor es la autoridad: vuelve a jugar las acciones y a evaluar la geometría.
    let ev;
    try { ev = evaluateAttempt(a.procedureId, a.mode, b.submission, actions); } catch { return c.json({ error: 'No se pudo evaluar la entrega.' }, 422); }
    const now = new Date();
    const duration = Math.min(MAX_ATTEMPT_SECONDS, Math.max(0, Math.round((now.getTime() - a.startedAt.getTime()) / 1000)));
    const [saved] = await db.update(attempts).set({
      status: 'completado', completedAt: now, durationSeconds: duration, score: ev.score, accuracy: ev.accuracy, closure: ev.closure,
      stepsCompleted: ev.stepsCompleted, stepsTotal: ev.stepsTotal, errorCount: ev.errorCount, sequenceViolations: ev.sequenceViolations,
      helpUsed: ev.helpUsed, areasToImprove: ev.areasToImprove, feedback: ev.feedback, checks: ev.checks, submission: { submission: b.submission ?? null, actions },
    }).where(and(eq(attempts.id, id), eq(attempts.status, 'en-curso'))).returning();
    if (!saved) return c.json({ error: 'Este intento ya se guardó.' }, 409);
    return c.json({ attempt: toApi(saved), evaluation: ev });
  });

  app.get('/api/attempts', auth, async (c) => {
    const mode = c.req.query('mode');
    // Los intentos abandonados sin guardar no son historial: por omisión solo se listan los completados.
    const all = c.req.query('estado') === 'todos';
    const rows = await db.select().from(attempts).where(and(eq(attempts.userId, c.get('user').id), all ? undefined : eq(attempts.status, 'completado'), mode && (MODES as string[]).includes(mode) ? eq(attempts.mode, mode as Mode) : undefined))
      .orderBy(desc(attempts.startedAt)).limit(300);
    return c.json({ attempts: rows.map(toApi) });
  });

  app.get('/api/attempts/:id', auth, async (c) => {
    const id = c.req.param('id');
    if (!isUuid(id)) return c.json({ error: 'Intento no encontrado.' }, 404);
    const [a] = await db.select().from(attempts).where(and(eq(attempts.id, id), eq(attempts.userId, c.get('user').id))).limit(1);
    return a ? c.json({ attempt: toApi(a) }) : c.json({ error: 'Intento no encontrado.' }, 404);
  });

  // Mejor puntaje por técnica y modo (agregado en la base, sin el tope de 300 intentos del historial): alimenta la ruta de aprendizaje.
  app.get('/api/me/path-progress', auth, async (c) => {
    const uid = c.get('user').id;
    const best = await db.select({ procedureId: attempts.procedureId, mode: attempts.mode, score: sql<number>`max(${attempts.score})` }).from(attempts)
      .where(and(eq(attempts.userId, uid), eq(attempts.status, 'completado'), eq(attempts.isExample, false), sql`${attempts.score} is not null`)).groupBy(attempts.procedureId, attempts.mode);
    const [ex] = await db.select({ n: sql<number>`count(*)::int` }).from(attempts).where(and(eq(attempts.userId, uid), eq(attempts.status, 'completado'), eq(attempts.isExample, true)));
    return c.json({ attempts: best.map((b) => ({ procedureId: b.procedureId, mode: b.mode, status: 'completado', score: Number(b.score), isExample: false })), exampleCompleted: ex?.n ?? 0 });
  });

  app.get('/api/me/analytics', auth, async (c) => {
    const rows = await db.select().from(attempts).where(eq(attempts.userId, c.get('user').id)).orderBy(desc(attempts.startedAt)).limit(2000);
    return c.json({ analytics: computeAnalytics(rows as AttemptRow[], moduleOf) });
  });

  // ---- Cohorte (instructor y administración) ----
  app.get('/api/instructor/students', auth, requireRole('instructor', 'admin'), async (c) => {
    const studs = await db.select().from(users).where(eq(users.role, 'student'));
    const all = await db.select().from(attempts);
    const out = studs.map((s) => {
      const rows = all.filter((a) => a.userId === s.id) as AttemptRow[];
      const an = computeAnalytics(rows, moduleOf);
      const last = rows.filter((r) => r.status === 'completado').map((r) => r.completedAt?.getTime() ?? 0).sort((a, b) => b - a)[0];
      return { id: s.id, name: s.name, email: s.email, isExample: s.isExample, attempts: an.attempts, minutes: an.minutes, avgScore: an.avgScore, bestScore: an.bestScore, areasToImprove: an.areasToImprove.slice(0, 3), lastActivity: last ? new Date(last).toISOString() : null, includesExample: an.includesExample };
    }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return c.json({ students: out });
  });

  app.notFound((c) => c.json({ error: 'No encontrado.' }, 404));
  return app;
}

type AttemptDb = typeof attempts.$inferSelect;
function toApi(a: AttemptDb) {
  const { submission: _s, ...rest } = a;
  return rest;
}
