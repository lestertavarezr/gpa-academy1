import type { Procedure } from '../content/schema';
import type { AttemptState } from '../engine/engine';

/** Parts are 0..100, or null when there was nothing to measure: their weight goes to the rest. */
export interface Parts {
  precision: number | null;
  order: number | null;
  decisions: number | null;
}
export interface PhaseScore extends Parts {
  id: string;
  /** Null when the case ended before this phase. */
  score: number | null;
}
export interface Score extends Parts {
  total: number;
  time: number;
  /** Null in guided mode, which is not graded. */
  passed: boolean | null;
  phases: PhaseScore[];
}

type Phase = Procedure['phases'][number];
type Weights = Procedure['scoring']['weights'];

const round = (n: number) => Math.round(n * 10) / 10;

function weighted(parts: Partial<Record<keyof Weights, number | null>>, weights: Weights): number {
  let sum = 0;
  let total = 0;
  for (const [name, value] of Object.entries(parts) as [keyof Weights, number | null][]) {
    if (value === null) continue;
    sum += value * weights[name];
    total += weights[name];
  }
  return total === 0 ? 0 : sum / total;
}

/** Steps never reached count as not done, so stopping early cannot raise the result. */
function parts(phases: Phase[], state: AttemptState): Parts {
  const ids = new Set(phases.map((p) => p.id));
  const steps = phases.flatMap((p) => p.steps);
  const decisions = steps.filter((s) => s.type === 'decision');
  const gestures = steps.filter((s) => s.type !== 'decision' && s.type !== 'info');
  const results = new Map(state.results.map((r) => [r.stepId, r]));
  const right = (list: typeof steps) => list.filter((s) => results.get(s.id)?.correct).length;
  const slips = state.slips.filter((s) => ids.has(s.phaseId)).length;
  const measured = gestures.map((s) => results.get(s.id)?.precision ?? null).filter((x) => x !== null);
  return {
    precision: measured.length ? (100 * measured.reduce((a, b) => a + b, 0)) / measured.length : null,
    order: gestures.length ? (100 * right(gestures)) / (gestures.length + slips) : null,
    decisions: decisions.length ? (100 * right(decisions)) / decisions.length : null,
  };
}

const rounded = (p: Parts): Parts => ({
  precision: p.precision === null ? null : round(p.precision),
  order: p.order === null ? null : round(p.order),
  decisions: p.decisions === null ? null : round(p.decisions),
});

/** Full marks within the limit, then down to zero at twice the limit. */
const timeScore = (elapsed: number, limit: number) => 100 * Math.min(1, Math.max(0, 2 - elapsed / limit));

/** Grades a finished attempt. */
export function scoreAttempt(p: Procedure, state: AttemptState, elapsedSec: number): Score {
  const { weights, passingScore, timeLimitSec } = p.scoring;
  const completed = state.status === 'completed';
  const whole = parts(p.phases, state);
  const time = completed ? timeScore(elapsedSec, timeLimitSec) : 0;
  const total = round(weighted({ ...whole, time }, weights));
  return {
    ...rounded(whole),
    time: round(time),
    total,
    passed: state.mode === 'evaluation' ? completed && total >= passingScore : null,
    phases: p.phases.map((phase, i) => {
      if (i > state.phase) return { id: phase.id, score: null, precision: null, order: null, decisions: null };
      const own = parts([phase], state);
      return { id: phase.id, score: round(weighted(own, weights)), ...rounded(own) };
    }),
  };
}
