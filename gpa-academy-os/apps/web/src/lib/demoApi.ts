/**
 * Modo demostración (VITE_DEMO=1): reemplaza la API HTTP por una implementación en memoria dentro del navegador,
 * para publicar la interfaz como una página estática. Usa el MISMO motor de `@gpa/shared` que el servidor
 * (puntaje, reglas de sesión, analítica y datos de ejemplo), pero:
 *  - no hay servidor ni base de datos: los datos viven en memoria y se pierden al recargar;
 *  - las cuentas son las de ejemplo (más las que registres en esta sesión), sin cookies ni bcrypt;
 *  - el "servidor" es el propio navegador, así que el puntaje no tiene valor de autoridad.
 */
import {
  EDUCATIONAL_NOTICE, EXTRA_STUDENTS, LIBRARY, LIBRARY_BY_ID, MAX_ATTEMPT_SECONDS, MODES, buildExampleAttempts, computeAnalytics,
  evaluateAttempt, moduleOf, sanitizeActions, type AttemptEvaluation, type AttemptRow, type Mode,
} from '@gpa/shared';

type Role = 'student' | 'instructor' | 'admin';
interface DemoUser { id: string; email: string; name: string; role: Role; isExample: boolean; password: string | null }
interface DemoAttempt extends AttemptRow {
  userId: string; stepsCompleted: number | null; stepsTotal: number | null; feedback: string[]; checks: unknown[];
}
export interface DemoResponse { status: number; data: unknown }

export const DEMO_PASSWORD = 'GpaDemo-2026';
const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`);
const ok = (data: unknown, status = 200): DemoResponse => ({ status, data: JSON.parse(JSON.stringify(data)) });
const err = (status: number, error: string): DemoResponse => ({ status, data: { error } });

let users: DemoUser[] | null = null;
let attempts: DemoAttempt[] = [];
let currentId: string | null = null;

function init() {
  if (users) return;
  const base: [string, string, Role][] = [
    ['estudiante@gpa.example', 'Estudiante de ejemplo', 'student'],
    ['instructor@gpa.example', 'Instructor de ejemplo', 'instructor'],
    ['admin@gpa.example', 'Administración de ejemplo', 'admin'],
  ];
  users = [
    ...base.map(([email, name, role]) => ({ id: uid(), email, name, role, isExample: true, password: DEMO_PASSWORD })),
    ...EXTRA_STUDENTS.map((s) => ({ id: uid(), email: s.email, name: s.name, role: 'student' as Role, isExample: true, password: null })),
  ];
  attempts = buildExampleAttempts().map((x) => ({
    id: uid(), userId: users!.find((u) => u.email === x.personEmail)!.id, procedureId: x.procedureId, mode: x.mode, status: 'completado',
    startedAt: x.startedAt, completedAt: x.completedAt, durationSeconds: x.durationSeconds, score: x.ev.score, accuracy: x.ev.accuracy, closure: x.ev.closure,
    stepsCompleted: x.ev.stepsCompleted, stepsTotal: x.ev.stepsTotal, errorCount: x.ev.errorCount, sequenceViolations: x.ev.sequenceViolations,
    helpUsed: x.ev.helpUsed, isExample: true, areasToImprove: x.ev.areasToImprove, feedback: x.ev.feedback, checks: x.ev.checks,
  }));
}

const publicUser = (u: DemoUser) => ({ id: u.id, email: u.email, name: u.name, role: u.role, isExample: u.isExample });
const toApi = (a: DemoAttempt) => ({ ...a, userId: undefined });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function demoRequest(path: string, method: string, body: unknown): DemoResponse {
  init();
  const url = new URL(path, 'http://demo.local');
  const p = url.pathname;
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const me = users!.find((u) => u.id === currentId) ?? null;

  if (p === '/api/health') return ok({ ok: true, db: false, demo: true });
  if (p === '/api/auth/register' && method === 'POST') {
    const name = String(b.name ?? '').trim(), email = String(b.email ?? '').trim().toLowerCase(), password = String(b.password ?? '');
    if (name.length < 2 || name.length > 120) return err(400, 'Escribe tu nombre (2 a 120 caracteres).');
    if (!EMAIL.test(email)) return err(400, 'El correo no es válido.');
    if (password.length < 8) return err(400, 'La contraseña debe tener al menos 8 caracteres.');
    if (users!.some((u) => u.email.toLowerCase() === email)) return err(409, 'Ya existe una cuenta con ese correo.');
    const u: DemoUser = { id: uid(), email, name, role: 'student', isExample: false, password };
    users!.push(u); currentId = u.id;
    return ok({ user: publicUser(u) }, 201);
  }
  if (p === '/api/auth/login' && method === 'POST') {
    const email = String(b.email ?? '').trim().toLowerCase();
    const u = users!.find((x) => x.email.toLowerCase() === email);
    if (!u || u.password === null || u.password !== String(b.password ?? '')) return err(401, 'Correo o contraseña incorrectos.');
    currentId = u.id;
    return ok({ user: publicUser(u) });
  }
  if (p === '/api/auth/logout' && method === 'POST') { currentId = null; return ok({ ok: true }); }
  if (!me) return err(401, 'Inicia sesión para continuar.');
  if (p === '/api/auth/me') return ok({ user: publicUser(me) });

  if (p === '/api/procedures') return ok({ notice: EDUCATIONAL_NOTICE, procedures: LIBRARY.map(({ description: _d, steps: _s, notes: _n, references: _r, ...card }) => card) });
  const proc = /^\/api\/procedures\/([^/]+)$/.exec(p);
  if (proc) { const e = LIBRARY_BY_ID[proc[1]]; return e ? ok({ notice: EDUCATIONAL_NOTICE, procedure: e }) : err(404, 'Técnica no encontrada.'); }

  if (p === '/api/attempts' && method === 'POST') {
    const procedureId = String(b.procedureId ?? ''), mode = String(b.mode ?? '');
    if (!(MODES as string[]).includes(mode)) return err(400, 'Modo no válido.');
    if (!LIBRARY_BY_ID[procedureId]) return err(404, 'Técnica no encontrada.');
    if (!moduleOf(procedureId)) return err(422, 'Esta técnica es solo de catálogo y no tiene simulador.');
    const a: DemoAttempt = { id: uid(), userId: me.id, procedureId, mode, status: 'en-curso', startedAt: new Date(), completedAt: null, durationSeconds: null, score: null, accuracy: null, closure: null,
      stepsCompleted: null, stepsTotal: null, errorCount: null, sequenceViolations: null, helpUsed: null, isExample: false, areasToImprove: [], feedback: [], checks: [] };
    attempts.push(a);
    return ok({ attempt: { id: a.id, procedureId, mode, startedAt: a.startedAt, status: a.status } }, 201);
  }
  const comp = /^\/api\/attempts\/([^/]+)\/complete$/.exec(p);
  if (comp && method === 'POST') {
    const a = attempts.find((x) => x.id === comp[1] && x.userId === me.id);
    if (!a) return err(404, 'Intento no encontrado.');
    if (a.status === 'completado') return err(409, 'Este intento ya se guardó.');
    const actions = sanitizeActions(b.actions);
    let ev: AttemptEvaluation;
    try { ev = evaluateAttempt(a.procedureId, a.mode as Mode, b.submission, actions); } catch { return err(422, 'No se pudo evaluar la entrega.'); }
    const now = new Date();
    Object.assign(a, {
      status: 'completado', completedAt: now, durationSeconds: Math.min(MAX_ATTEMPT_SECONDS, Math.max(0, Math.round((now.getTime() - a.startedAt.getTime()) / 1000))),
      score: ev.score, accuracy: ev.accuracy, closure: ev.closure, stepsCompleted: ev.stepsCompleted, stepsTotal: ev.stepsTotal, errorCount: ev.errorCount,
      sequenceViolations: ev.sequenceViolations, helpUsed: ev.helpUsed, areasToImprove: ev.areasToImprove, feedback: ev.feedback, checks: ev.checks,
    });
    return ok({ attempt: toApi(a), evaluation: ev });
  }
  if (p === '/api/attempts' && method === 'GET') {
    const mode = url.searchParams.get('mode');
    const todos = url.searchParams.get('estado') === 'todos';
    const rows = attempts.filter((a) => a.userId === me.id && (todos || a.status === 'completado') && (!mode || a.mode === mode)).sort((x, y) => y.startedAt.getTime() - x.startedAt.getTime());
    return ok({ attempts: rows.map(toApi) });
  }
  if (p === '/api/me/path-progress') {
    // Igual que el servidor: los intentos de ejemplo se ven en el panel, pero no cuentan para la ruta.
    const mine = attempts.filter((a) => a.userId === me.id && a.status === 'completado' && a.score !== null);
    const best = new Map<string, number>();
    for (const a of mine.filter((x) => !x.isExample)) { const k = `${a.procedureId}|${a.mode}`; best.set(k, Math.max(best.get(k) ?? 0, a.score!)); }
    return ok({ attempts: [...best].map(([k, score]) => { const [procedureId, mode] = k.split('|'); return { procedureId, mode, status: 'completado', score, isExample: false }; }), exampleCompleted: mine.filter((x) => x.isExample).length });
  }
  if (p === '/api/me/analytics') return ok({ analytics: computeAnalytics(attempts.filter((a) => a.userId === me.id), moduleOf) });

  if (p === '/api/instructor/students') {
    if (me.role === 'student') return err(403, 'No tienes permiso para ver esta sección.');
    const out = users!.filter((u) => u.role === 'student').map((s) => {
      const rows = attempts.filter((a) => a.userId === s.id);
      const an = computeAnalytics(rows, moduleOf);
      const last = rows.filter((r) => r.status === 'completado').map((r) => r.completedAt?.getTime() ?? 0).sort((x, y) => y - x)[0];
      return { id: s.id, name: s.name, email: s.email, isExample: s.isExample, attempts: an.attempts, minutes: an.minutes, avgScore: an.avgScore, bestScore: an.bestScore,
        areasToImprove: an.areasToImprove.slice(0, 3), lastActivity: last ? new Date(last).toISOString() : null, includesExample: an.includesExample };
    }).sort((x, y) => x.name.localeCompare(y.name, 'es'));
    return ok({ students: out });
  }
  return err(404, 'No encontrado.');
}
