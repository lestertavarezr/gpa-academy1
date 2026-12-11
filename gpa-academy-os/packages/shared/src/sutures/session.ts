import type { StepStatus } from '../common/types';
import type { SessionState } from '../common/session';
import { KNOT_TURNS } from './knot';
import type { KnotKind, SutureSpec, SutureSubmission } from './types';

export const loopCountOf = (spec: SutureSpec): number => spec.passes.filter((p) => p.loop).length;

/** Pasos de la técnica (el número depende de ella: bucles y acercamiento son opcionales). */
export function sutureSteps(spec: SutureSpec, sub: SutureSubmission, st: SessionState, knot: KnotKind): StepStatus[] {
  const n = spec.passes.length;
  const need = KNOT_TURNS[knot];
  const marksDone = n > 0 ? sub.passes.length >= n : sub.knot.length >= need;
  const steps: StepStatus[] = [{ id: 'revisar', label: 'Revisar la herida', done: st.reviewed }];
  if (n > 0) steps.push({ id: 'marcar', label: 'Marcar las pasadas', done: sub.passes.length >= n });
  const loops = loopCountOf(spec);
  if (loops > 0) steps.push({ id: 'bucles', label: 'Pasar por los bucles', done: spec.passes.every((p, i) => !p.loop || sub.loops.includes(i)) });
  steps.push({ id: 'confirmar', label: 'Confirmar las pasadas', done: marksDone && st.confirmed });
  if (spec.approach) steps.push({ id: 'acercar', label: 'Acercar los bordes', done: sub.approach !== null });
  if (n > 0) steps.push({ id: 'nudo', label: 'Dar las vueltas del nudo', done: sub.knot.length >= need });
  steps.push({ id: 'mover', label: n > 0 ? 'Animar la aguja' : 'Cerrar el nudo', done: marksDone && st.moved });
  return steps;
}
