import { describe, expect, it } from 'vitest';
import { beginStroke, emptyTrace, followSegment, isComplete, keyboardStep, precisionOf, undoStroke } from '../../src/engine/trace';

const guide = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
const drag = (points: [number, number][], from = beginStroke(emptyTrace)) =>
  points.slice(1).reduce((t, [x, y], i) => followSegment(t, guide, { x: points[i][0], y: points[i][1] }, { x, y }), from);

describe('trace', () => {
  it('follows the whole line with full precision', () => {
    const t = drag([[0, 0], [100, 0], [100, 100]]);
    expect(isComplete(t)).toBe(true);
    expect(precisionOf(t)).toBeCloseTo(1);
  });

  it('is less precise away from the line', () => {
    const t = drag([[0, -16], [116, -16], [116, 100]]);
    expect(isComplete(t)).toBe(true);
    expect(precisionOf(t)!).toBeGreaterThan(0.3);
    expect(precisionOf(t)!).toBeLessThan(0.7);
  });

  it('cannot take a shortcut to the end', () => {
    expect(isComplete(drag([[0, 0], [100, 100]]))).toBe(false);
  });

  it('pauses, resumes and undoes strokes', () => {
    const first = drag([[0, 0], [60, 0]]);
    const second = drag([[60, 0], [100, 0], [100, 40]], beginStroke(first));
    expect(first.progress).toBeCloseTo(0.3);
    expect(second.progress).toBeCloseTo(0.7);
    expect(undoStroke(second)).toEqual(first);
    expect(undoStroke(undoStroke(second)).progress).toBe(0);
  });

  it('does not measure precision by keyboard', () => {
    let t = emptyTrace;
    for (let i = 0; i < 10; i++) t = keyboardStep(t, 0.1);
    expect(isComplete(t)).toBe(true);
    expect(precisionOf(t)).toBeNull();
  });
});
