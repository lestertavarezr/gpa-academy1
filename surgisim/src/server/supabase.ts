import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceKey: string;
}

/** Null means local mode: no accounts, attempts in memory. */
export function supabaseConfig(): SupabaseConfig | null {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env;
  if (url && anonKey && serviceKey) return { url, anonKey, serviceKey };
  if (url || anonKey || serviceKey) throw new Error('Faltan variables de Supabase: ver .env.example');
  // Each request may reach another instance there, so attempts in memory would get lost.
  if (process.env.VERCEL) throw new Error('En Vercel hace falta Supabase: ver .env.example');
  return null;
}

/** Bypasses RLS. Never pass anything it returns to the browser without checking who asks. */
export const serviceClient = (c: SupabaseConfig) =>
  createClient(c.url, c.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

/** Acts as the signed-in user, under RLS. */
export async function userClient(c: SupabaseConfig) {
  const jar = await cookies();
  return createServerClient(c.url, c.anonKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        try {
          for (const { name, value, options } of all) jar.set(name, value, options);
        } catch {
          // Pages cannot set cookies; the middleware already refreshed the session.
        }
      },
    },
  });
}
