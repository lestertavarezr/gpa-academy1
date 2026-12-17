import type { SessionAction } from './types';
import { ACTION_TYPES } from './types';

export interface SessionState {
  reviewed: boolean;
  marked: boolean;
  confirmed: boolean;
  moved: boolean;
  jumps: number;
  help: number;
}

export const initialSession = (): SessionState => ({ reviewed: false, marked: false, confirmed: false, moved: false, jumps: 0, help: 0 });

/**
 * Reducer de sesión. Lo usan el navegador (vista previa) y el servidor (autoridad).
 * Salto de secuencia = marcar sin haber revisado el caso, o lanzar la transferencia
 * antes de confirmar el diseño. Corregir el diseño (volver a marcar) antes de entregar
 * no cuenta como salto: solo exige confirmar de nuevo.
 */
export function sessionReducer(s: SessionState, a: SessionAction): SessionState {
  switch (a.t) {
    case 'revisar':
      return { ...s, reviewed: true };
    case 'marcar':
      return { ...s, marked: true, confirmed: false, jumps: s.jumps + (s.reviewed || s.marked ? 0 : 1) };
    case 'confirmar':
      return s.marked ? { ...s, confirmed: true } : s;
    case 'mover':
      return { ...s, moved: true, jumps: s.jumps + (s.confirmed ? 0 : 1) };
    case 'ayuda':
      return { ...s, help: s.help + 1 };
    default:
      return s;
  }
}

export function replay(actions: SessionAction[]): SessionState {
  return actions.reduce(sessionReducer, initialSession());
}

/** Valida y recorta una lista de acciones recibida de un cliente. */
export function sanitizeActions(raw: unknown, max = 2000): SessionAction[] {
  if (!Array.isArray(raw)) return [];
  const out: SessionAction[] = [];
  for (const r of raw.slice(0, max)) {
    const t = (r as { t?: unknown })?.t;
    if (typeof t === 'string' && (ACTION_TYPES as readonly string[]).includes(t)) out.push({ t } as SessionAction);
  }
  return out;
}
