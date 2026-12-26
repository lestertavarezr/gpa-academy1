import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { replay, type Action, type Mode } from '../../src/engine/engine';
import { buildReport } from '../../src/scoring/report';
import { scoreAttempt } from '../../src/scoring/score';
import { reportPdf } from '../../src/scoring/ReportPdf';
import { parseProcedure } from '../../src/server/procedures';
import { solve } from '../solve';

const file = 'content/practice/practica-de-gestos.json';
const p = parseProcedure(readFileSync(file, 'utf8'), file);
const limit = p.scoring.timeLimitSec;
const perfect = solve(p).map((a) => ('precision' in a ? { ...a, precision: 1 } : a));
const score = (actions: Action[], elapsed = 60, mode: Mode = 'evaluation') =>
  scoreAttempt(p, replay(p, mode, actions), elapsed);
const slip: Action = { type: 'clip', target: 'cystic-artery-clip-1', precision: null };
const wrong = (a: Action): Action => (a.type === 'decide' ? { ...a, option: a.option === 0 ? 1 : 0 } : a);
const last = perfect.length - 1;

describe('score', () => {
  it('gives 100 to a perfect run', () => {
    expect(score(perfect)).toMatchObject({ total: 100, precision: 100, order: 100, decisions: 100, time: 100, passed: true });
  });

  it('does not penalise the keyboard, which has no path to measure', () => {
    const keyboard = perfect.map((a) => ('precision' in a ? { ...a, precision: null } : a));
    expect(score(keyboard)).toMatchObject({ total: 100, precision: null, passed: true });
  });

  it('takes points for each kind of mistake, in its own part and phase', () => {
    const slipped = score([perfect[0], slip, ...perfect.slice(1)]);
    expect(slipped.order).toBeLessThan(100);
    expect(slipped).toMatchObject({ precision: 100, decisions: 100 });
    expect(slipped.phases.map((x) => x.order === 100)).toEqual([false, true, true]);
    const answered = score([...perfect.slice(0, last), wrong(perfect[last])]);
    expect(answered).toMatchObject({ order: 100, precision: 100 });
    expect(answered.decisions).toBeLessThan(100);
  });

  it('takes the time points gradually after the limit', () => {
    expect([limit, limit * 1.5, limit * 2, limit * 9].map((t) => score(perfect, t).time)).toEqual([100, 50, 0, 0]);
  });

  it('never passes a stopped case, nor rewards stopping early', () => {
    const harm: Action = { type: 'cut', target: 'main-bile-duct-line', precision: 1 };
    const early = score([perfect[0], harm]);
    const late = score([...perfect.slice(0, last), harm]);
    expect(early).toMatchObject({ passed: false, time: 0, total: 0 });
    expect(early.phases[1].score).toBeNull();
    expect(late.passed).toBe(false);
    expect(late.total).toBeLessThan(100);
  });

  it('does not grade guided mode', () => {
    expect(score(perfect, 60, 'guided')).toMatchObject({ total: 100, passed: null });
  });
});

describe('report', () => {
  const events = [perfect[0], slip, slip, ...perfect.slice(1, last), wrong(perfect[last])];
  const report = buildReport(
    p,
    { mode: 'evaluation', startedAt: 0, finishedAt: 90_000, events: events.map((action) => ({ action })), score: score(events, 90) },
    false,
  );

  it('explains the mistakes, once each', () => {
    expect(report.elapsedSec).toBe(90);
    expect(report.phases[0].issues).toMatchObject([
      { kind: 'order', did: 'Colocar clip: Arteria cística, punto 1', times: 2, expected: expect.any(String) },
    ]);
    const { decision } = p.phases.at(-1)!.steps.at(-1)!;
    expect(report.phases.at(-1)!.issues).toMatchObject([
      { kind: 'decision', question: decision!.question, correct: decision!.options[decision!.correct] },
    ]);
  });

  it('becomes a PDF', async () => {
    const pdf = await reportPdf({ ...report, owner: 'Ángela Muñoz' });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
