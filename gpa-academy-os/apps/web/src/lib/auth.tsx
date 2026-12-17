import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, UNAUTHORIZED_EVENT } from './api';

export type Role = 'student' | 'instructor' | 'admin';
export interface AuthUser { id: string; email: string; name: string; role: Role; isExample: boolean }
export const ROLE_LABEL: Record<Role, string> = { student: 'Estudiante', instructor: 'Instructor', admin: 'Administración' };

interface AuthCtx {
  user: AuthUser | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(name: string, email: string, password: string): Promise<void>;
  logout(): Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ user: AuthUser }>('/api/auth/me').then((r) => setUser(r.user)).catch((e) => { if (!(e instanceof ApiError) || e.status !== 401) console.warn(e); }).finally(() => setLoading(false));
  }, []);

  // Si el servidor responde 401 en medio del uso, la sesión venció: se vuelve al inicio de sesión.
  useEffect(() => {
    const off = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, off);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, off);
  }, []);

  const login = useCallback(async (email: string, password: string) => { setUser((await api<{ user: AuthUser }>('/api/auth/login', { method: 'POST', body: { email, password } })).user); }, []);
  const register = useCallback(async (name: string, email: string, password: string) => { setUser((await api<{ user: AuthUser }>('/api/auth/register', { method: 'POST', body: { name, email, password } })).user); }, []);
  const logout = useCallback(async () => { try { await api('/api/auth/logout', { method: 'POST' }); } finally { setUser(null); } }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout }), [user, loading, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fuera de AuthProvider');
  return c;
}
