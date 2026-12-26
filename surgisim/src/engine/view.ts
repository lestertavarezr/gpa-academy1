import type { Procedure } from '../content/schema';
import { openSteps, type AttemptState, type Mode, type Status } from './engine';

/** The part of an attempt the browser may see at this moment. */
export interface AttemptView {
  mode: Mode;
  status: Status;
  phase: number;
  /** Number of recorded actions; the next action must carry it. */
  seq: number;
  elapsedSec: number;
  done: string[];
  slips: number;
  wrongDecisions: number;
  failure: AttemptState['failure'];
  /** Once finished. `passed` is null in guided mode. */
  result?: { total: number; passed: boolean | null };
  /** Common errors of the phase, only in guided mode. */
  advice?: string[];
  prompt:
    | { kind: 'info'; stepId: string; text: string }
    | { kind: 'decision'; stepId: string; question: string; options: string[] }
    /** `help` is only present in guided mode. */
    | { kind: 'action'; help?: { text: string; target: string; instrument?: string } }
    | null;
}

export function toView(p: Procedure, state: AttemptState, meta: Pick<AttemptView, 'seq' | 'elapsedSec' | 'result'>): AttemptView {
  return {
    ...meta,
    mode: state.mode,
    status: state.status,
    phase: state.phase,
    done: state.done,
    slips: state.slips.length,
    wrongDecisions: state.results.filter((r) => !r.correct).length,
    failure: state.failure,
    ...(state.mode === 'guided' && { advice: p.phases[state.phase].commonErrors }),
    prompt: state.status === 'in_progress' ? prompt(p, state) : null,
  };
}

function prompt(p: Procedure, state: AttemptState): AttemptView['prompt'] {
  const [step] = openSteps(p, state);
  if (step.type === 'info') return { kind: 'info', stepId: step.id, text: step.hint! };
  if (step.decision) {
    const { question, options } = step.decision;
    return { kind: 'decision', stepId: step.id, question, options };
  }
  if (state.mode === 'evaluation') return { kind: 'action' };
  return { kind: 'action', help: { text: step.hint!, target: step.target!, instrument: step.instrument } };
}
