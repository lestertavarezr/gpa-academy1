import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt, lte } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Db } from './db/client';
import { attempts, sessions, users, type User } from './db/schema';

export const COOKIE = 'gpa_session';
export const SESSION_DAYS = 7;
export const BCRYPT_COST = 10;

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
/** Hash de relleno para que un correo inexistente tarde lo mismo que uno existente. */
export const DUMMY_HASH = bcrypt.hashSync('relleno-sin-uso', BCRYPT_COST);

export const newToken = (): string => randomBytes(32).toString('base64url');
export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

export type AuthUser = Pick<User, 'id' | 'email' | 'name' | 'role' | 'isExample'>;
export const publicUser = (u: User): AuthUser => ({ id: u.id, email: u.email, name: u.name, role: u.role, isExample: u.isExample });

export async function createSession(db: Db, userId: string, c: Context, secure: boolean): Promise<void> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(sessions).values({ userId, tokenHash: sha256(token), expiresAt });
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure, path: '/', maxAge: SESSION_DAYS * 86400 });
}

export async function destroySession(db: Db, c: Context): Promise<void> {
  const token = getCookie(c, COOKIE);
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  deleteCookie(c, COOKIE, { path: '/' });
}

export type Env = { Variables: { user: User } };

/** Exige sesión válida y deja el usuario en el contexto. */
export const requireAuth = (db: Db): MiddlewareHandler<Env> => async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) return c.json({ error: 'No has iniciado sesión.' }, 401);
  const rows = await db.select({ user: users }).from(sessions).innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  if (rows.length === 0) { deleteCookie(c, COOKIE, { path: '/' }); return c.json({ error: 'La sesión expiró o no es válida.' }, 401); }
  c.set('user', rows[0].user);
  await next();
};

export const requireRole = (...roles: User['role'][]): MiddlewareHandler<Env> => async (c, next) => {
  if (!roles.includes(c.get('user').role)) return c.json({ error: 'No tienes permiso para ver esto.' }, 403);
  await next();
};

/** Limitador en memoria del proceso: máximo `max` intentos por minuto y dirección IP. */
export function rateLimiter(max = 25, windowMs = 60_000) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (ip: string): boolean => {
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || h.reset <= now) { hits.set(ip, { n: 1, reset: now + windowMs }); return true; }
    h.n++;
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    return h.n <= max;
  };
}

/**
 * Dirección del cliente para el limitador. Solo se confía en X-Forwarded-For si TRUST_PROXY=1
 * (la API escucha en 127.0.0.1 y solo la alcanza el proxy de Vite o un proxy inverso propio);
 * si no, cualquiera podría saltarse el límite cambiando esa cabecera.
 */
export function clientIp(c: Context): string {
  const xf = process.env.TRUST_PROXY === '1' ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() : undefined;
  if (xf) return xf;
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  return env?.incoming?.socket?.remoteAddress ?? 'local';
}

/** Borra las sesiones vencidas (la tabla no debe crecer sin límite). Devuelve cuántas se eliminaron. */
export async function purgeExpiredSessions(db: Db): Promise<number> {
  const gone = await db.delete(sessions).where(lte(sessions.expiresAt, new Date())).returning({ id: sessions.id });
  return gone.length;
}

/** Borra los intentos que se abrieron y nunca se guardaron en más de 7 días (no tienen puntaje ni historial). */
export async function purgeStaleAttempts(db: Db, days = 7): Promise<number> {
  const gone = await db.delete(attempts).where(and(eq(attempts.status, 'en-curso'), lt(attempts.startedAt, new Date(Date.now() - days * 86400_000)))).returning({ id: attempts.id });
  return gone.length;
}
