import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { apply, initialState, openSteps, replay, type Action, type Mode } from '../../src/engine/engine';
import { toView } from '../../src/engine/view';
import { parseProcedure } from '../../src/server/procedures';
import { solve } from '../solve';
import { attemptReport, recordAction, resumeAttempt, startAttempt } from '../../src/server/attempts';

const file = 'content/practice/practica-de-gestos.json';
const p = parseProcedure(readFileSync(file, 'utf8'), file);

const solution = solve(p);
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

describe('groups', () => {
  const grouped = structuredClone(p);
  for (const step of grouped.phases[1].steps.slice(1, 4)) step.group = 'clips';
  const clip = (n: number): Action => ({ type: 'clip', target: `cystic-duct-clip-${n}`, precision: null });
  const start = before('clip-1');

  it('takes the steps of a group in any order and then goes on', () => {
    const two = replay(grouped, 'evaluation', [...start, clip(3), clip(1)]);
    expect(two.slips).toEqual([]);
    expect(openSteps(grouped, two).map((s) => s.id)).toEqual(['clip-2']);
    const three = apply(grouped, two, clip(2)).state;
    expect(openSteps(grouped, three).map((s) => s.id)).toEqual(['pregunta-critica']);
    expect(three.results.slice(-3).map((r) => r.stepId)).toEqual(['clip-3', 'clip-1', 'clip-2']);
    expect(three.flags).toContain('conducto-clipado');
  });

  it('still counts what is outside the group, and hints at what is left', () => {
    const state = replay(grouped, 'guided', [...start, clip(1), { type: 'clip', target: 'cystic-artery-clip-1', precision: null }]);
    expect(state.slips).toHaveLength(1);
    expect(toView(grouped, state, { seq: 0, elapsedSec: 0 }).prompt).toMatchObject({ help: { target: 'cystic-duct-clip-2' } });
  });

  it('ends the case when the group is the last thing in it', () => {
    const last = { ...grouped, phases: [{ ...grouped.phases[1], steps: grouped.phases[1].steps.slice(1, 4) }] };
    expect(replay(last, 'guided', [clip(2), clip(3), clip(1)]).status).toBe('completed');
  });
});

describe('view', () => {
  const at = (mode: Mode, step: string) => toView(p, replay(p, mode, before(step)), { seq: 0, elapsedSec: 0 });

  it('helps in guided mode only', () => {
    expect(at('guided', 'clip-1').prompt).toMatchObject({ help: { target: 'cystic-duct-clip-1' } });
    expect(at('evaluation', 'clip-1').prompt).toEqual({ kind: 'action' });
    expect(at('guided', 'clip-1').advice).toEqual(p.phases[1].commonErrors);
    expect(at('evaluation', 'clip-1')).not.toHaveProperty('advice');
  });

  it('shows a question without its answer', () => {
    const { prompt } = at('guided', 'pregunta-critica');
    expect(Object.keys(prompt!).sort()).toEqual(['kind', 'options', 'question', 'stepId']);
  });
});

describe('attempts', () => {
  const [me, other] = ['me', 'other'];
  const begin = async (mode: Mode, now?: number) => (await startAttempt(me, p.id, mode, now))!.attemptId;

  it('does not apply the same action twice', async () => {
    const id = await begin('evaluation');
    expect(await recordAction(me, id, 0, solution[0])).toMatchObject({ outcome: { kind: 'correct' }, view: { seq: 1 } });
    expect(await recordAction(me, id, 0, solution[0])).toMatchObject({ conflict: { seq: 1 } });
  });

  it('freezes the clock at the end', async () => {
    const id = await begin('evaluation', 0);
    await recordAction(me, id, 0, cut('main-bile-duct-line'), 5_000);
    expect(await recordAction(me, id, 1, solution[0], 60_000)).toMatchObject({
      outcome: { kind: 'ignored' },
      view: { status: 'failed_critical', elapsedSec: 5, result: { passed: false } },
    });
  });

  it('rejects unknown ids', async () => {
    expect(await startAttempt(me, 'nope', 'guided')).toBeNull();
    expect(await recordAction(me, 'nope', 0, solution[0])).toBe('not_found');
  });

  it('belong to one person', async () => {
    const id = await begin('evaluation');
    expect(await recordAction(other, id, 0, solution[0])).toBe('not_found');
    expect(await resumeAttempt(other, id)).toBeNull();
    await recordAction(me, id, 0, cut('main-bile-duct-line'));
    expect(await attemptReport(other, id)).toBeNull();
    expect(await attemptReport(me, id)).toMatchObject({ status: 'failed_critical' });
  });

  it('can be resumed, and have no report until they end', async () => {
    const id = await begin('evaluation', 0);
    await recordAction(me, id, 0, solution[0], 1_000);
    expect(await resumeAttempt(me, id, 9_000)).toMatchObject({ view: { seq: 1, elapsedSec: 9 } });
    expect(await attemptReport(me, id)).toBeNull();
  });
});
