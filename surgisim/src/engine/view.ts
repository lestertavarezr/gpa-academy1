import type { Procedure } from '../content/schema';
import type { AttemptState, Mode, Status } from './engine';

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
  prompt:
    | { kind: 'info'; stepId: string; text: string }
    | { kind: 'decision'; stepId: string; question: string; options: string[] }
    /** `help` is only present in guided mode. */
    | { kind: 'action'; help?: { text: string; target: string; instrument?: string } }
    | null;
}

export function toView(p: Procedure, state: AttemptState, meta: { seq: number; elapsedSec: number }): AttemptView {
  return {
    ...meta,
    mode: state.mode,
    status: state.status,
    phase: state.phase,
    done: state.done,
    slips: state.slips.length,
    wrongDecisions: state.results.filter((r) => !r.correct).length,
    failure: state.failure,
    prompt: state.status === 'in_progress' ? prompt(p, state) : null,
  };
}

function prompt(p: Procedure, state: AttemptState): AttemptView['prompt'] {
  const step = p.phases[state.phase].steps[state.step];
  if (step.type === 'info') return { kind: 'info', stepId: step.id, text: step.hint! };
  if (step.decision) {
    const { question, options } = step.decision;
    return { kind: 'decision', stepId: step.id, question, options };
  }
  if (state.mode === 'evaluation') return { kind: 'action' };
  return { kind: 'action', help: { text: step.hint!, target: step.target!, instrument: step.instrument } };
}
