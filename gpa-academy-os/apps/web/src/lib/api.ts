export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const UNAUTHORIZED_EVENT = 'gpa:sesion-vencida';
export const DEMO = import.meta.env.VITE_DEMO === '1';

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (DEMO) {
    // Modo demostración: sin servidor (ver lib/demoApi.ts). Se carga en diferido para no pesar en la compilación normal.
    const { demoRequest } = await import('./demoApi');
    const r = demoRequest(path, init.method ?? 'GET', init.body);
    if (r.status >= 400) throw new ApiError(r.status, (r.data as { error?: string }).error ?? `Error ${r.status}`);
    return r.data as T;
  }
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión o que la API esté en marcha (npm run start:local).');
  }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* sin cuerpo */ }
  if (!res.ok) {
    // Sesión vencida o revocada en medio del uso: avisa a la app para volver al inicio de sesión (no aplica al propio login).
    if (res.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    const fallback = res.status >= 502 && res.status <= 504 ? 'El servidor no responde. Reintenta en unos segundos.' : `Error ${res.status}`;
    throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? fallback);
  }
  return data as T;
}
