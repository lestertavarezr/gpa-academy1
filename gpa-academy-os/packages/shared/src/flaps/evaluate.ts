import type { AttemptEvaluation, Mode, SessionAction, StepStatus } from '../common/types';
import { computeScore, feedbackFrom } from '../common/score';
import { replay } from '../common/session';
import { effectiveParams, sanitizeMarks, type FlapSubmission } from './exercise';
import { getFlapModel } from './models';

export const FLAP_STEP_LABELS = {
  revisar: 'Revisar el defecto',
  marcar: 'Marcar el diseño',
  confirmar: 'Confirmar el diseño',
  mover: 'Simular la transferencia',
} as const;

/** Evaluación completa de un intento de colgajo (la usa el servidor como autoridad). */
export function evaluateFlapAttempt(id: string, mode: Mode, submission: FlapSubmission, actions: SessionAction[]): AttemptEvaluation {
  const model = getFlapModel(id);
  if (!model) throw new Error(`Colgajo desconocido: ${id}`);
  const params = effectiveParams(id, mode, submission.params);
  const def = model.caseDef(params);
  const marks = sanitizeMarks(submission.marks, def.markCount);
  const st = replay(actions);
  const complete = marks.length >= def.markCount;
  const ev = model.evaluate(marks, params);
  const steps: StepStatus[] = [
    { id: 'revisar', label: FLAP_STEP_LABELS.revisar, done: st.reviewed },
    { id: 'marcar', label: FLAP_STEP_LABELS.marcar, done: complete },
    { id: 'confirmar', label: FLAP_STEP_LABELS.confirmar, done: complete && st.confirmed },
    { id: 'mover', label: FLAP_STEP_LABELS.mover, done: complete && st.moved },
  ];
  const empty = marks.length === 0;
  const breakdown = computeScore({ steps, controls: ev.controls, closure: ev.closure, jumps: st.jumps, help: st.help, empty });
  const { feedback, areas } = empty
    ? { feedback: ['La entrega está vacía: no se marcó ningún punto.'], areas: ['Marcado del diseño'] }
    : feedbackFrom(ev.controls, ev.closure, ev.closureLabel, st.jumps);
  return { ...breakdown, checks: ev.controls, steps, areasToImprove: areas, feedback, closureLabel: ev.closureLabel, closureDetail: ev.closureDetail, empty };
}
