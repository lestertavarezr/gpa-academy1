import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { apply, initialState, replay, type Action, type Mode } from '../../src/engine/engine';
import { toView } from '../../src/engine/view';
import { parseProcedure } from '../../src/server/procedures';
import { recordAction, startAttempt } from '../../src/server/attempts';

const file = 'content/practice/practica-de-gestos.json';
const p = parseProcedure(readFileSync(file, 'utf8'), file);

/** The perfect run, derived from the content. */
const solution: Action[] = p.phases.flatMap((phase) => phase.steps).map((s): Action => {
  switch (s.type) {
    case 'info':
      return { type: 'acknowledge', stepId: s.id };
    case 'decision':
      return { type: 'decide', stepId: s.id, option: s.decision!.correct };
    case 'select_instrument':
      return { type: s.type, target: s.target!, instrument: s.instrument! };
    default:
      return { type: s.type, target: s.target!, precision: 0.9 };
  }
});
const before = (stepId: string) =>
  solution.slice(0, p.phases.flatMap((x) => x.steps).findIndex((s) => s.id === stepId));
const cut = (target: string): Action => ({ type: 'cut', target, precision: 1 });

describe('engine', () => {
  it('completes a perfect run', () => {
    const end = replay(p, 'evaluation', solution);
    expect(end).toMatchObject({ status: 'completed', slips: [], failure: null });
    expect(end.results).toHaveLength(solution.length);
    expect(end.results.every((r) => r.correct)).toBe(true);
  });

  it('records an action out of order without advancing', () => {
    const state = replay(p, 'guided', before('clip-1'));
    const { state: next, outcome } = apply(p, state, { type: 'clip', target: 'cystic-duct-clip-2', precision: 1 });
    expect(outcome.kind).toBe('wrong_order');
    expect(next).toMatchObject({ phase: state.phase, step: state.step, done: state.done });
    expect(next.slips).toHaveLength(1);
  });

  it('stops the case when cutting an unsecured structure, at any step', () => {
    for (const step of ['abrir-peritoneo', 'clip-2', 'pregunta-critica']) {
      const { state, outcome } = apply(p, replay(p, 'evaluation', before(step)), cut('cystic-duct-line'));
      expect(outcome.kind).toBe('critical');
      expect(state).toMatchObject({ status: 'failed_critical', failure: { consequence: expect.any(String) } });
    }
  });

  it('never allows a hazard with no way to disarm it', () => {
    const { outcome } = apply(p, replay(p, 'guided', before('cortar-conducto')), cut('main-bile-duct-line'));
    expect(outcome.kind).toBe('critical');
  });

  it('explains a wrong decision and moves on', () => {
    const state = replay(p, 'evaluation', before('pregunta-pausa'));
    const { state: next, outcome } = apply(p, state, { type: 'decide', stepId: 'pregunta-pausa', option: 0 });
    expect(outcome).toMatchObject({ kind: 'answered', correct: false, rationale: expect.any(String) });
    expect(next.phase).toBe(1);
  });

  it('stops the case on a wrong critical decision', () => {
    const state = replay(p, 'evaluation', before('pregunta-critica'));
    expect(apply(p, state, { type: 'decide', stepId: 'pregunta-critica', option: 1 }).state.status).toBe('failed_critical');
  });

  it('ignores stale answers, repeats and anything after the end', () => {
    const start = initialState('guided');
    expect(apply(p, start, { type: 'decide', stepId: 'pregunta-pausa', option: 1 }).outcome.kind).toBe('ignored');
    const opened = replay(p, 'guided', before('clip-1'));
    expect(apply(p, opened, cut('peritoneum-line')).outcome.kind).toBe('ignored');
    expect(apply(p, replay(p, 'guided', solution), cut('cystic-duct-line')).outcome.kind).toBe('ignored');
  });
});

describe('view', () => {
  const at = (mode: Mode, step: string) => toView(p, replay(p, mode, before(step)), { seq: 0, elapsedSec: 0 });

  it('helps in guided mode only', () => {
    expect(at('guided', 'clip-1').prompt).toMatchObject({ help: { target: 'cystic-duct-clip-1' } });
    expect(at('evaluation', 'clip-1').prompt).toEqual({ kind: 'action' });
  });

  it('shows a question without its answer', () => {
    const { prompt } = at('guided', 'pregunta-critica');
    expect(Object.keys(prompt!).sort()).toEqual(['kind', 'options', 'question', 'stepId']);
  });
});

describe('attempts', () => {
  it('does not apply the same action twice', () => {
    const { attemptId } = startAttempt(p.id, 'evaluation')!;
    expect(recordAction(attemptId, 0, solution[0])).toMatchObject({ outcome: { kind: 'correct' }, view: { seq: 1 } });
    expect(recordAction(attemptId, 0, solution[0])).toMatchObject({ conflict: { seq: 1 } });
  });

  it('freezes the clock at the end', () => {
    const { attemptId } = startAttempt(p.id, 'evaluation', 0)!;
    recordAction(attemptId, 0, cut('main-bile-duct-line'), 5_000);
    expect(recordAction(attemptId, 1, solution[0], 60_000)).toMatchObject({
      outcome: { kind: 'ignored' },
      view: { status: 'failed_critical', elapsedSec: 5 },
    });
  });

  it('rejects unknown ids', () => {
    expect(startAttempt('nope', 'guided')).toBeNull();
    expect(recordAction('nope', 0, solution[0])).toBe('not_found');
  });
});
