import { z } from 'zod';
import { gestureTypes, isArmed, type Procedure } from '../content/schema';

/**
 * Pure step engine. The server owns it: it replays the recorded actions of an
 * attempt, so the same log always gives the same state.
 */

export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.enum(gestureTypes),
    target: z.string().max(100),
    /** 0..1, or null when the gesture was done by keyboard and has no path to measure. */
    precision: z.number().min(0).max(1).nullable(),
  }),
  z.strictObject({
    type: z.literal('select_instrument'),
    target: z.string().max(100),
    instrument: z.string().max(100),
  }),
  z.strictObject({ type: z.literal('decide'), stepId: z.string().max(100), option: z.number().int().nonnegative() }),
  z.strictObject({ type: z.literal('acknowledge'), stepId: z.string().max(100) }),
]);
type Step = Procedure['phases'][number]['steps'][number];
export type Action = z.infer<typeof actionSchema>;

export type Mode = 'guided' | 'evaluation';
export type Status = 'in_progress' | 'completed' | 'failed_critical';

export interface AttemptState {
  mode: Mode;
  status: Status;
  phase: number;
  step: number;
  flags: string[];
  /** Completed manipulations, `type:target[:instrument]`, for drawing the scene. */
  done: string[];
  results: { phaseId: string; stepId: string; correct: boolean; precision: number | null }[];
  /** Actions that were not the expected one. */
  slips: { phaseId: string; stepId: string; action: Action }[];
  failure: { consequence: string; rationale: string } | null;
}

export type Outcome =
  | { kind: 'correct' }
  | { kind: 'wrong_order' }
  | { kind: 'critical' }
  /** Nothing to judge: repeated, stale or impossible action. */
  | { kind: 'ignored' }
  | { kind: 'answered'; correct: boolean; correctOption: string; rationale: string };

export function initialState(mode: Mode): AttemptState {
  return {
    mode,
    status: 'in_progress',
    phase: 0,
    step: 0,
    flags: [],
    done: [],
    results: [],
    slips: [],
    failure: null,
  };
}

/** Steps that can be done now: one, or those left in the current group. */
export function openSteps(p: Procedure, state: AttemptState): Step[] {
  const { steps } = p.phases[state.phase];
  const step = steps[state.step];
  if (!step.group) return [step];
  const finished = new Set(state.results.map((r) => r.stepId));
  return steps.filter((s) => s.group === step.group && !finished.has(s.id));
}

export function apply(p: Procedure, state: AttemptState, action: Action): { state: AttemptState; outcome: Outcome } {
  const same = (kind: 'ignored') => ({ state, outcome: { kind } as Outcome });
  if (state.status !== 'in_progress') return same('ignored');

  const phase = p.phases[state.phase];
  const open = openSteps(p, state);
  const step = open[0];

  const advance = (correct: boolean, precision: number | null, done?: string, made = step): AttemptState => {
    // `state.step` stays at the start of a group until the whole group is done.
    const size = step.group ? phase.steps.filter((s) => s.group === step.group).length : 1;
    const next = open.length > 1 ? state.step : state.step + size;
    const lastStep = next >= phase.steps.length;
    const lastPhase = state.phase === p.phases.length - 1;
    return {
      ...state,
      status: lastStep && lastPhase ? 'completed' : 'in_progress',
      phase: lastStep && !lastPhase ? state.phase + 1 : state.phase,
      step: lastStep ? (lastPhase ? state.step : 0) : next,
      flags: correct ? [...state.flags, ...made.sets] : state.flags,
      done: done ? [...state.done, done] : state.done,
      results: [...state.results, { phaseId: phase.id, stepId: made.id, correct, precision }],
    };
  };
  const stop = (from: AttemptState, consequence: string, rationale: string) => ({
    state: { ...from, status: 'failed_critical' as const, failure: { consequence, rationale } },
    outcome: { kind: 'critical' } as Outcome,
  });

  if (action.type === 'acknowledge') {
    if (step.type !== 'info' || step.id !== action.stepId) return same('ignored');
    return { state: advance(true, null), outcome: { kind: 'correct' } };
  }

  if (action.type === 'decide') {
    const d = step.decision;
    if (!d || step.id !== action.stepId || action.option >= d.options.length) return same('ignored');
    const correct = action.option === d.correct;
    if (!correct && step.critical) {
      const results = [...state.results, { phaseId: phase.id, stepId: step.id, correct, precision: null }];
      return stop({ ...state, results }, step.consequence!, d.rationale);
    }
    return {
      state: advance(correct, null),
      outcome: { kind: 'answered', correct, correctOption: d.options[d.correct], rationale: d.rationale },
    };
  }

  // Manipulations. Harm is checked first: it does not matter which step we are in.
  const isInstrument = action.type === 'select_instrument';
  const key = isInstrument ? `${action.type}:${action.target}:${action.instrument}` : `${action.type}:${action.target}`;
  if (state.done.includes(key)) return same('ignored');

  const flags = new Set(state.flags);
  const hazard = p.hazards.find((h) => h.action === action.type && h.target === action.target && isArmed(h, flags));
  if (hazard) return stop({ ...state, done: [...state.done, key] }, hazard.consequence, hazard.rationale);

  const expected = open.find(
    (s) =>
      s.type === action.type && s.target === action.target && (!isInstrument || s.instrument === action.instrument),
  );
  if (expected) {
    return {
      state: advance(true, isInstrument ? null : action.precision, key, expected),
      outcome: { kind: 'correct' },
    };
  }
  return {
    state: { ...state, slips: [...state.slips, { phaseId: phase.id, stepId: step.id, action }] },
    outcome: { kind: 'wrong_order' },
  };
}

export function replay(p: Procedure, mode: Mode, actions: Action[]): AttemptState {
  return actions.reduce((state, action) => apply(p, state, action).state, initialState(mode));
}
