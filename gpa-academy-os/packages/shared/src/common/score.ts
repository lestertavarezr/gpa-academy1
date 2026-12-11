import type { Control, ScoreBreakdown, StepStatus } from './types';
import { clamp } from '../geometry/math';

/** Peso de cada parte del puntaje (suman 1). */
export const WEIGHTS = { steps: 0.22, precision: 0.43, closure: 0.25, sequence: 0.1 } as const;
/** Penalización por salto de secuencia. */
export const JUMP_PENALTY = 0.34;
/** Un control por debajo de este crédito se considera no logrado. */
export const ACHIEVED_THRESHOLD = 0.8;

/** Crédito 0..1: completo hasta `full`, cero desde `zero`, lineal entre ambos. */
export function bandScore(error: number, full: number, zero: number): number {
  const e = Math.abs(error);
  if (e <= full) return 1;
  if (e >= zero) return 0;
  return 1 - (e - full) / (zero - full);
}

export function makeControl(c: {
  id: string; label: string; unit: string; measured: number | null; target: number;
  full: number; zero: number; advice: string; area: string; error?: number;
}): Control {
  const error = c.measured === null ? c.zero : (c.error ?? Math.abs(c.measured - c.target));
  const score = c.measured === null ? 0 : bandScore(error, c.full, c.zero);
  return {
    id: c.id, label: c.label, unit: c.unit, measured: c.measured, target: c.target,
    error, full: c.full, zero: c.zero, score, achieved: score >= ACHIEVED_THRESHOLD,
    advice: c.advice, area: c.area,
  };
}

export const meanScore = (controls: Control[]): number =>
  controls.length === 0 ? 0 : controls.reduce((s, c) => s + c.score, 0) / controls.length;

export interface ScoreInput {
  steps: StepStatus[];
  controls: Control[];
  closure: number;
  jumps: number;
  help: number;
  /** Verdadero si no se marcó nada: la entrega vale 0. */
  empty: boolean;
}

/**
 * Fórmula única para todas las técnicas y modos (0..100):
 *  0,22 pasos + 0,43 precisión media + 0,25 cierre/aproximación + 0,10 secuencia.
 * El modo cambia la asistencia, no la fórmula.
 */
export function computeScore(i: ScoreInput): ScoreBreakdown {
  const stepsTotal = i.steps.length;
  const stepsCompleted = i.steps.filter((s) => s.done).length;
  const stepCompletion = stepsTotal === 0 ? 0 : stepsCompleted / stepsTotal;
  const accuracy = meanScore(i.controls);
  const closure = clamp(i.closure, 0, 1);
  const sequence = stepsCompleted === 0 && i.jumps === 0 ? 0 : Math.max(0, 1 - JUMP_PENALTY * i.jumps);
  const raw = 100 * (WEIGHTS.steps * stepCompletion + WEIGHTS.precision * accuracy + WEIGHTS.closure * closure + WEIGHTS.sequence * sequence);
  const score = i.empty ? 0 : Math.round(clamp(raw, 0, 100) * 10) / 10;
  return {
    score,
    accuracy: i.empty ? 0 : Math.round(accuracy * 1000) / 10,
    closure: i.empty ? 0 : Math.round(closure * 1000) / 10,
    stepCompletion: Math.round(stepCompletion * 1000) / 10,
    sequence: Math.round(sequence * 1000) / 10,
    stepsCompleted,
    stepsTotal,
    errorCount: i.controls.filter((c) => !c.achieved).length,
    sequenceViolations: i.jumps,
    helpUsed: i.help,
  };
}

/** Retroalimentación y áreas a reforzar a partir de los controles no logrados. */
export function feedbackFrom(controls: Control[], closure: number, closureLabel: string, jumps: number): { feedback: string[]; areas: string[] } {
  const feedback: string[] = [];
  const areas: string[] = [];
  for (const c of controls) {
    if (!c.achieved) {
      feedback.push(c.advice);
      if (!areas.includes(c.area)) areas.push(c.area);
    }
  }
  if (closure < ACHIEVED_THRESHOLD) {
    feedback.push(`${closureLabel}: ${Math.round(closure * 100)} %. Revisa el diseño para que cubra mejor.`);
    if (!areas.includes('Cierre y aproximación')) areas.push('Cierre y aproximación');
  }
  if (jumps > 0) {
    feedback.push(`Se registró ${jumps} salto${jumps === 1 ? '' : 's'} de secuencia: revisa el caso antes de marcar y confirma antes de simular.`);
    if (!areas.includes('Secuencia del procedimiento')) areas.push('Secuencia del procedimiento');
  }
  if (feedback.length === 0) feedback.push('Todos los controles de la figura de práctica quedaron dentro de banda.');
  return { feedback, areas };
}
