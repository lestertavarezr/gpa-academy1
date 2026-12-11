import type { AttemptEvaluation, Mode, SessionAction } from './common/types';
import { evaluateFlapAttempt } from './flaps/evaluate';
import { getFlapModel } from './flaps/models';
import { getSutureSpec, evaluateSutureAttempt } from './sutures/evaluate';
import type { ModuleId } from './common/types';

/** ¿A qué módulo pertenece un procedimiento interactivo? null si no existe o es solo catálogo. */
export function moduleOf(id: string): ModuleId | null {
  if (getFlapModel(id)) return 'colgajos';
  if (getSutureSpec(id)) return 'suturas';
  return null;
}

/** Punto único de evaluación: la API lo usa como autoridad y el navegador como vista previa. */
export function evaluateAttempt(procedureId: string, mode: Mode, submission: unknown, actions: SessionAction[]): AttemptEvaluation {
  const m = moduleOf(procedureId);
  if (m === 'colgajos') {
    const s = (submission ?? {}) as { marks?: unknown; params?: { angle?: number } };
    return evaluateFlapAttempt(procedureId, mode, { marks: (s.marks as never) ?? [], params: s.params }, actions);
  }
  if (m === 'suturas') return evaluateSutureAttempt(procedureId, mode, submission, actions);
  throw new Error(`Procedimiento no interactivo: ${procedureId}`);
}
