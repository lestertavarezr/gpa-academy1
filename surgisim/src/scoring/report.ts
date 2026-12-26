import type { Procedure } from '../content/schema';
import { apply, initialState, openSteps, type Action, type Mode, type Status } from '../engine/engine';
import { scenes } from '../scene/registry';
import type { Parts, Score } from './score';

export type Issue =
  | { kind: 'order'; did: string; expected: string; times: number }
  | { kind: 'decision'; question: string; chosen: string; correct: string; rationale: string };

export interface Report {
  title: string;
  mode: Mode;
  status: Status;
  startedAt: number;
  elapsedSec: number;
  timeLimitSec: number;
  passingScore: number;
  weights: Procedure['scoring']['weights'];
  score: Score;
  reviewed: boolean;
  failure: { consequence: string; rationale: string } | null;
  phases: ({ title: string; score: number | null; issues: Issue[] } & Parts)[];
  references: string[];
}

const VERB = {
  cut: 'Cortar',
  clip: 'Colocar clip',
  suture: 'Suturar',
  retract: 'Traccionar',
  identify: 'Señalar',
};

function describe(p: Procedure, action: Action): string {
  if (!('target' in action)) return '';
  const scene = scenes[p.scene];
  const nodes = [...scene.ports, ...scene.guides, ...scene.markers, ...scene.landmarks];
  const place = nodes.find((n) => n.id === action.target)?.label ?? action.target;
  if (action.type !== 'select_instrument') return `${VERB[action.type]}: ${place}`;
  const instrument = p.instruments.find((i) => i.id === action.instrument)?.name ?? action.instrument;
  return `${instrument} en ${place}`;
}

/** Replays a finished attempt and explains every mistake. Reveals answers: only for finished attempts. */
export function buildReport(
  p: Procedure,
  attempt: { mode: Mode; startedAt: number; finishedAt: number; events: { action: Action }[]; score: Score },
  reviewed: boolean,
): Report {
  const issues: Issue[][] = p.phases.map(() => []);
  let state = initialState(attempt.mode);
  for (const { action } of attempt.events) {
    const list = issues[state.phase];
    const [step] = openSteps(p, state);
    const { state: next, outcome } = apply(p, state, action);
    if (action.type === 'decide' && next.results.length > state.results.length && !next.results.at(-1)!.correct) {
      const { question, options, correct, rationale } = step.decision!;
      list.push({ kind: 'decision', question, chosen: options[action.option], correct: options[correct], rationale });
    }
    if (outcome.kind === 'wrong_order') {
      const did = describe(p, action);
      const expected =
        step.type === 'decision'
          ? 'Responder primero la pregunta pendiente.'
          : step.type === 'info'
            ? 'Leer primero la indicación y continuar.'
            : step.hint!;
      const same = list.find((i) => i.kind === 'order' && i.did === did && i.expected === expected);
      if (same?.kind === 'order') same.times++;
      else list.push({ kind: 'order', did, expected, times: 1 });
    }
    state = next;
  }
  return {
    title: p.title,
    mode: attempt.mode,
    status: state.status,
    startedAt: attempt.startedAt,
    elapsedSec: Math.floor((attempt.finishedAt - attempt.startedAt) / 1000),
    timeLimitSec: p.scoring.timeLimitSec,
    passingScore: p.scoring.passingScore,
    weights: p.scoring.weights,
    score: attempt.score,
    reviewed,
    failure: state.failure,
    phases: p.phases.map((phase, i) => {
      const { id: _, ...score } = attempt.score.phases[i];
      return { title: phase.title, ...score, issues: issues[i] };
    }),
    references: p.references,
  };
}
