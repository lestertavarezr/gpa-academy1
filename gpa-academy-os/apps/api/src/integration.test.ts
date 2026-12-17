import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, like } from 'drizzle-orm';
import { FLAP_MODELS, evaluateAttempt, referenceSubmission, SUTURE_SPECS } from '@gpa/shared';
import { createApp } from './app';
import { connect } from './db/client';
import { runMigrations } from './db/migrate';
import { attempts, sessions, users } from './db/schema';
import { purgeExpiredSessions, purgeStaleAttempts } from './auth';
import { syncProcedures } from './procedures';
import { seed, DEMO_PASSWORD } from './db/seed';

const { db, pool } = connect();
const app = createApp({ db, rateLimitPerMinute: 1000 });
const stamp = Date.now();
const email = `test.${stamp}@prueba.example`;

class Client {
  cookie = '';
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await app.request(path, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) { const pair = set.split(';')[0]; this.cookie = pair.endsWith('=') ? '' : pair; }
    const text = await res.text();
    return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
  }
}
const FULL = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }];

beforeAll(async () => { await runMigrations(pool, () => {}); await syncProcedures(db); });
afterAll(async () => { await db.delete(users).where(like(users.email, '%@prueba.example')); await pool.end(); });

describe('API de GPA ACADEMY OS', () => {
  const student = new Client();
  let attemptId = '';

  it('responde el estado de salud y la base', async () => {
    const r = await new Client().call('GET', '/api/health');
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true, db: true });
  });

  it('las rutas protegidas exigen sesión', async () => {
    for (const p of ['/api/auth/me', '/api/procedures', '/api/attempts', '/api/me/analytics', '/api/instructor/students']) {
      expect((await new Client().call('GET', p)).status).toBe(401);
    }
  });

  it('registra un estudiante: cookie HttpOnly, SameSite=Lax, 7 días, y solo crea estudiantes', async () => {
    const r = await student.call('POST', '/api/auth/register', { name: 'Persona de Prueba', email, password: 'clave-segura-123', role: 'admin' });
    expect(r.status).toBe(201);
    expect(r.json.user.role).toBe('student');
    const cookie = r.headers.get('set-cookie')!;
    expect(cookie).toMatch(/gpa_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=604800/);
    const [row] = await db.select().from(users).where(eq(users.email, email));
    expect(row.passwordHash).toMatch(/^\$2[aby]\$10\$/); // bcrypt, coste 10
    expect(row.isExample).toBe(false);
  });

  it('rechaza correo repetido, contraseña corta y cuerpo que no es JSON', async () => {
    const c = new Client();
    expect((await c.call('POST', '/api/auth/register', { name: 'X Y', email, password: 'otra-clave-123' })).status).toBe(409);
    expect((await c.call('POST', '/api/auth/register', { name: 'X Y', email: `b.${stamp}@prueba.example`, password: 'corta' })).status).toBe(400);
    const res = await app.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' });
    expect(res.status).toBe(400);
  });

  it('el token de sesión se guarda solo como SHA-256', async () => {
    const token = student.cookie.split('=')[1];
    const rows = await pool.query('SELECT token_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = $1', [email]);
    expect(rows.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows.rows[0].token_hash).not.toContain(token);
  });

  it('GET /api/auth/me devuelve al usuario', async () => {
    const r = await student.call('GET', '/api/auth/me');
    expect(r.status).toBe(200);
    expect(r.json.user.email).toBe(email);
  });

  it('el catálogo expone 74 técnicas con 53 interactivas', async () => {
    const r = await student.call('GET', '/api/procedures');
    expect(r.json.procedures).toHaveLength(74);
    expect(r.json.procedures.filter((p: { interactive: boolean }) => p.interactive)).toHaveLength(53);
    expect(r.json.procedures.every((p: { revisionExperto: string }) => p.revisionExperto === 'pendiente')).toBe(true);
    expect((await student.call('GET', '/api/procedures/limberg')).json.procedure.steps.length).toBeGreaterThan(0);
    expect((await student.call('GET', '/api/procedures/no-existe')).status).toBe(404);
  });

  it('no permite abrir un intento de una técnica solo de catálogo ni con modo inválido', async () => {
    expect((await student.call('POST', '/api/attempts', { procedureId: 'diep', mode: 'practica' })).status).toBe(422);
    expect((await student.call('POST', '/api/attempts', { procedureId: 'limberg', mode: 'experto' })).status).toBe(400);
    expect((await student.call('POST', '/api/attempts', { procedureId: 'nope', mode: 'practica' })).status).toBe(404);
  });

  it('guarda un intento de Limberg: el puntaje lo calcula el servidor, no el cliente', async () => {
    const start = await student.call('POST', '/api/attempts', { procedureId: 'limberg', mode: 'evaluacion' });
    expect(start.status).toBe(201);
    attemptId = start.json.attempt.id;
    const marks = FLAP_MODELS['limberg'].referenceMarks({});
    const done = await student.call('POST', `/api/attempts/${attemptId}/complete`, { submission: { marks }, actions: FULL, score: 100, accuracy: 100 });
    expect(done.status).toBe(200);
    const expected = evaluateAttempt('limberg', 'evaluacion', { marks }, FULL as never);
    expect(done.json.attempt.score).toBe(expected.score);
    expect(done.json.attempt.score).toBeGreaterThanOrEqual(96);
    expect(done.json.attempt.status).toBe('completado');
    expect(done.json.attempt.stepsCompleted).toBe(4);
    expect(done.json.evaluation.checks.length).toBeGreaterThan(0);
  });

  it('un cliente que envía un puntaje inventado no lo consigue: un diseño malo puntúa bajo', async () => {
    const s = await student.call('POST', '/api/attempts', { procedureId: 'limberg', mode: 'practica' });
    const r = await student.call('POST', `/api/attempts/${s.json.attempt.id}/complete`, { submission: { marks: [{ x: 5, y: -12 }, { x: 18, y: -14 }] }, actions: FULL, score: 100 });
    expect(r.json.attempt.score).toBeLessThan(60);
  });

  it('no se puede guardar dos veces el mismo intento', async () => {
    expect((await student.call('POST', `/api/attempts/${attemptId}/complete`, { submission: { marks: [] }, actions: [] })).status).toBe(409);
  });

  it('una entrega vacía vale 0', async () => {
    const s = await student.call('POST', '/api/attempts', { procedureId: 'avance', mode: 'practica' });
    const r = await student.call('POST', `/api/attempts/${s.json.attempt.id}/complete`, { submission: { marks: [] }, actions: [{ t: 'revisar' }] });
    expect(r.json.attempt.score).toBe(0);
  });

  it('guarda también una sutura con el puntaje del servidor', async () => {
    const sub = referenceSubmission(SUTURE_SPECS['punto-simple']);
    const s = await student.call('POST', '/api/attempts', { procedureId: 'punto-simple', mode: 'practica' });
    const r = await student.call('POST', `/api/attempts/${s.json.attempt.id}/complete`, { submission: sub, actions: FULL });
    expect(r.status).toBe(200);
    expect(r.json.attempt.score).toBeGreaterThanOrEqual(99);
  });

  it('el historial y la analítica son solo del usuario y respetan el tope de dos horas', async () => {
    const h = await student.call('GET', '/api/attempts');
    expect(h.json.attempts.length).toBeGreaterThanOrEqual(4);
    expect(h.json.attempts.every((a: { isExample: boolean }) => a.isExample === false)).toBe(true);
    const [row] = await db.select().from(attempts).where(eq(attempts.id, attemptId));
    await db.update(attempts).set({ durationSeconds: 99999 }).where(eq(attempts.id, row.id));
    const a = (await student.call('GET', '/api/me/analytics')).json.analytics;
    expect(a.attempts).toBeGreaterThanOrEqual(4);
    expect(a.minutes).toBeLessThan(125); // 99999 s se topa a 7200 s = 120 min por intento
    expect(a.includesExample).toBe(false);
  });

  it('un estudiante recibe 403 en la cohorte', async () => {
    expect((await student.call('GET', '/api/instructor/students')).status).toBe(403);
  });

  it('otro estudiante no ve ni completa los intentos ajenos', async () => {
    const other = new Client();
    await other.call('POST', '/api/auth/register', { name: 'Otra Persona', email: `otra.${stamp}@prueba.example`, password: 'clave-segura-456' });
    expect((await other.call('GET', `/api/attempts/${attemptId}`)).status).toBe(404);
    expect((await other.call('POST', `/api/attempts/${attemptId}/complete`, { submission: {}, actions: [] })).status).toBe(404);
    expect((await other.call('GET', '/api/attempts')).json.attempts).toHaveLength(0);
  });

  it('cerrar sesión revoca la sesión en el servidor', async () => {
    const c = new Client();
    await c.call('POST', '/api/auth/login', { email, password: 'clave-segura-123' });
    const old = c.cookie;
    expect((await c.call('POST', '/api/auth/logout')).status).toBe(200);
    const reuse = new Client(); reuse.cookie = old;
    expect((await reuse.call('GET', '/api/auth/me')).status).toBe(401);
  });

  it('login con contraseña mala falla sin revelar si el correo existe', async () => {
    const a = await new Client().call('POST', '/api/auth/login', { email, password: 'mala-mala-mala' });
    const b = await new Client().call('POST', '/api/auth/login', { email: 'nadie@prueba.example', password: 'mala-mala-mala' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.json.error).toBe(b.json.error);
  });
});

describe('roles y datos de ejemplo', () => {
  beforeAll(async () => { await seed(db); });

  it('el instructor y la administración ven la cohorte; la de ejemplo viene marcada', async () => {
    for (const mail of ['instructor@gpa.example', 'admin@gpa.example']) {
      const c = new Client();
      expect((await c.call('POST', '/api/auth/login', { email: mail, password: DEMO_PASSWORD })).status).toBe(200);
      const r = await c.call('GET', '/api/instructor/students');
      expect(r.status).toBe(200);
      expect(r.json.students.length).toBeGreaterThanOrEqual(4);
      expect(r.json.students.some((s: { isExample: boolean }) => s.isExample)).toBe(true);
    }
  });

  it('el estudiante de ejemplo entra, ve datos de ejemplo marcados y la cohorte le da 403', async () => {
    const c = new Client();
    expect((await c.call('POST', '/api/auth/login', { email: 'estudiante@gpa.example', password: DEMO_PASSWORD })).status).toBe(200);
    expect((await c.call('GET', '/api/me/analytics')).json.analytics.includesExample).toBe(true);
    expect((await c.call('GET', '/api/instructor/students')).status).toBe(403);
  });

  it('el seed es repetible: borra y recrea solo los intentos de ejemplo, nunca los reales', async () => {
    const real = await db.select().from(attempts).where(eq(attempts.isExample, false));
    const before = real.length;
    expect(before).toBeGreaterThan(0);
    const r1 = await seed(db);
    const r2 = await seed(db);
    expect(r2.attempts).toBe(r1.attempts);
    const after = await db.select().from(attempts).where(eq(attempts.isExample, false));
    expect(after.length).toBe(before);
  });

  it('limita los intentos de acceso por minuto y dirección IP', async () => {
    const strict = createApp({ db, rateLimitPerMinute: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) {
      // Sin TRUST_PROXY la cabecera X-Forwarded-For se ignora: rotarla no evita el límite.
      const res = await strict.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `203.0.113.${i}` }, body: JSON.stringify({ email: 'x@y.example', password: 'nope-nope' }) });
      codes.push(res.status);
    }
    expect(codes).toEqual([401, 401, 401, 429, 429]);
  });

  it('rechaza contraseñas de más de 72 bytes (bcrypt las truncaría en silencio)', async () => {
    const c = new Client();
    const r = await c.call('POST', '/api/auth/register', { name: 'Larga', email: `larga.${stamp}@prueba.example`, password: 'á'.repeat(40) });
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/72 bytes/);
    const ok = await c.call('POST', '/api/auth/register', { name: 'Justa', email: `justa.${stamp}@prueba.example`, password: 'a'.repeat(72) });
    expect(ok.status).toBe(201);
  });

  it('corta cuerpos de más de 512 KB con 413', async () => {
    const c = new Client();
    const r = await c.call('POST', '/api/auth/login', { email: 'x@y.example', password: 'x'.repeat(600 * 1024) });
    expect(r.status).toBe(413);
  });

  it('limpia las sesiones vencidas y respeta las vigentes', async () => {
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const past = new Date(Date.now() - 3600_000), future = new Date(Date.now() + 3600_000);
    await db.insert(sessions).values([{ userId: u.id, tokenHash: `vencida-${stamp}`, expiresAt: past }, { userId: u.id, tokenHash: `vigente-${stamp}`, expiresAt: future }]);
    const n = await purgeExpiredSessions(db);
    expect(n).toBeGreaterThanOrEqual(1);
    const left = await db.select().from(sessions).where(eq(sessions.userId, u.id));
    expect(left.some((x) => x.tokenHash === `vencida-${stamp}`)).toBe(false);
    expect(left.some((x) => x.tokenHash === `vigente-${stamp}`)).toBe(true);
  });

  describe('ruta de aprendizaje e historial', () => {
    const c = new Client();
    let uid = '';
    it('prepara un estudiante con más de 300 intentos', async () => {
      const r = await c.call('POST', '/api/auth/register', { name: 'Muchos intentos', email: `muchos.${stamp}@prueba.example`, password: 'ClaveSegura-2026' });
      expect(r.status).toBe(201);
      uid = r.json.user.id;
      const old = new Date(Date.now() - 30 * 86400_000);
      const rows: (typeof attempts.$inferInsert)[] = [{ userId: uid, procedureId: 'nudo', mode: 'evaluacion', status: 'completado', score: 91, startedAt: old, completedAt: old, durationSeconds: 60 }];
      for (let i = 0; i < 310; i++) rows.push({ userId: uid, procedureId: 'punto-simple', mode: 'guiado', status: 'completado', score: 40 + (i % 20), startedAt: new Date(Date.now() - i * 1000), completedAt: new Date(), durationSeconds: 30 });
      rows.push({ userId: uid, procedureId: 'continua', mode: 'guiado', status: 'completado', score: 100, isExample: true, startedAt: new Date(), completedAt: new Date(), durationSeconds: 30 });
      rows.push({ userId: uid, procedureId: 'avance', mode: 'guiado', status: 'en-curso', startedAt: new Date() });
      await db.insert(attempts).values(rows);
    });
    it('el progreso agregado ve el intento antiguo aunque el historial se corte en 300', async () => {
      const hist = (await c.call('GET', '/api/attempts')).json.attempts;
      expect(hist.length).toBe(300);
      expect(hist.some((a: { procedureId: string }) => a.procedureId === 'nudo')).toBe(false); // el más viejo quedó fuera del historial…
      const r = await c.call('GET', '/api/me/path-progress');
      expect(r.status).toBe(200);
      const best = r.json.attempts as { procedureId: string; mode: string; score: number }[];
      expect(best.find((b) => b.procedureId === 'nudo' && b.mode === 'evaluacion')?.score).toBe(91); // …pero la ruta lo conserva
      expect(best.find((b) => b.procedureId === 'punto-simple' && b.mode === 'guiado')?.score).toBe(59);
      expect(best.some((b) => b.procedureId === 'continua')).toBe(false); // ejemplo: no cuenta
      expect(best.some((b) => b.procedureId === 'avance')).toBe(false); // en curso: no cuenta
      expect(r.json.exampleCompleted).toBe(1);
    });
    it('el historial omite los intentos sin guardar salvo que se pidan', async () => {
      const normal = (await c.call('GET', '/api/attempts?mode=guiado')).json.attempts as { status: string }[];
      expect(normal.every((a) => a.status === 'completado')).toBe(true);
      const todos = (await c.call('GET', '/api/attempts?mode=guiado&estado=todos')).json.attempts as { procedureId: string }[];
      expect(todos.some((a) => a.procedureId === 'avance')).toBe(true);
    });
    it('el mantenimiento borra solo los intentos sin guardar de más de 7 días', async () => {
      const longAgo = new Date(Date.now() - 10 * 86400_000);
      await db.insert(attempts).values([{ userId: uid, procedureId: 'avance', mode: 'practica', status: 'en-curso', startedAt: longAgo }, { userId: uid, procedureId: 'avance', mode: 'evaluacion', status: 'completado', score: 50, startedAt: longAgo, completedAt: longAgo, durationSeconds: 10 }]);
      const n = await purgeStaleAttempts(db);
      expect(n).toBeGreaterThanOrEqual(1);
      const mine = await db.select().from(attempts).where(eq(attempts.userId, uid));
      expect(mine.some((a) => a.status === 'en-curso' && a.startedAt.getTime() < Date.now() - 7 * 86400_000)).toBe(false);
      expect(mine.some((a) => a.status === 'completado' && a.score === 50)).toBe(true); // los completados viejos se conservan
      expect(mine.some((a) => a.procedureId === 'avance' && a.mode === 'guiado' && a.status === 'en-curso')).toBe(true); // el reciente se conserva
    });
  });
});
