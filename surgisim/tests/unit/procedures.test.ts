import { describe, expect, it } from 'vitest';
import { apply, replay } from '../../src/engine/engine';
import { procedures } from '../../src/server/procedures';
import { solve } from '../solve';

describe.each([...procedures().values()].map((p) => [p.id, p] as const))('%s', (_, p) => {
  const solution = solve(p);
  it('can be completed without mistakes', () => {
    const end = replay(p, 'evaluation', solution);
    expect(end).toMatchObject({ status: 'completed', slips: [], failure: null });
    expect(end.results.every((r) => r.correct)).toBe(true);
  });

  it('stops at every hazard from the first step', () => {
    for (const h of p.hazards) {
      const action = { type: h.action, target: h.target, precision: null };
      expect(apply(p, replay(p, 'evaluation', []), action).outcome.kind, h.id).toBe('critical');
    }
  });

  it('disarms each hazard only once its flags are held', () => {
    solution.forEach((_, i) => {
      const state = replay(p, 'evaluation', solution.slice(0, i));
      for (const h of p.hazards) {
        if (state.done.includes(`${h.action}:${h.target}`)) continue;
        const armed = p.hazards.some(
          (o) =>
            o.action === h.action &&
            o.target === h.target &&
            (!o.unless.length || o.unless.some((f) => !state.flags.includes(f))),
        );
        const { outcome } = apply(p, state, { type: h.action, target: h.target, precision: null });
        expect(outcome.kind === 'critical', `${h.id} at ${i}`).toBe(armed);
      }
    });
  });
});
