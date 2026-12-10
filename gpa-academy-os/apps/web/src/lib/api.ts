export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const DEMO = import.meta.env.VITE_DEMO === '1';

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (DEMO) {
    // Modo demostración: sin servidor (ver lib/demoApi.ts). Se carga en diferido para no pesar en la compilación normal.
    const { demoRequest } = await import('./demoApi');
    const r = demoRequest(path, init.method ?? 'GET', init.body);
    if (r.status >= 400) throw new ApiError(r.status, (r.data as { error?: string }).error ?? `Error ${r.status}`);
    return r.data as T;
  }
  const res = await fetch(path, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* sin cuerpo */ }
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? `Error ${res.status}`);
  return data as T;
}
