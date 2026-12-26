import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseConfig, userClient } from './supabase';

export interface User {
  id: string;
  /** Null in local mode, which has no accounts. */
  name: string | null;
}

const LOCAL = 'surgisim-local';

export async function currentUser(): Promise<User | null> {
  const config = supabaseConfig();
  if (!config) {
    const id = (await cookies()).get(LOCAL)?.value;
    return id ? { id, name: null } : null;
  }
  const { data } = await (await userClient(config)).auth.getClaims();
  if (!data) return null;
  const { sub, email, user_metadata: meta } = data.claims;
  return { id: sub, name: String(meta?.full_name || email || '') };
}

/** For route handlers. In local mode the first attempt gives the browser an id. */
export async function requestUser(): Promise<User | null> {
  const user = await currentUser();
  if (user || supabaseConfig()) return user;
  const id = randomUUID();
  (await cookies()).set(LOCAL, id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 });
  return { id, name: null };
}

/** For pages: sends visitors without an account to sign in, and back. */
export async function pageUser(path: string): Promise<User | null> {
  const user = await currentUser();
  if (!user && supabaseConfig()) redirect(`/entrar?volver=${encodeURIComponent(path)}`);
  return user;
}

/** Only paths of this site. */
export const safePath = (path: unknown): string =>
  typeof path === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(path) ? path : '/';
