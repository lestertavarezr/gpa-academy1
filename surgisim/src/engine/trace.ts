/** Geometry of the "drag along a guide line" gesture, in screen pixels. */

export interface Point {
  x: number;
  y: number;
}

export interface Trace {
  /** 0..1 along the guide. */
  progress: number;
  /** Distance to the line, integrated over progress. */
  deviation: number;
  /** False as soon as part of it was done by keyboard. */
  measured: boolean;
  /** State at the start of each stroke, for undo. */
  strokes: Omit<Trace, 'strokes'>[];
}

export const emptyTrace: Trace = { progress: 0, deviation: 0, measured: true, strokes: [] };

/** Distance in px within which the pointer still follows the guide. */
export const TOLERANCE = 28;
/** Deviation that a steady hand has anyway. */
const SLACK = 4;
/** How far ahead of the current progress the pointer may catch the line. */
const REACH = 0.3;

export function beginStroke({ strokes, ...now }: Trace): Trace {
  return { ...now, strokes: [...strokes, now] };
}

export function undoStroke(t: Trace): Trace {
  const last = t.strokes.at(-1);
  return last ? { ...last, strokes: t.strokes.slice(0, -1) } : t;
}

export function isComplete(t: Trace): boolean {
  return t.progress >= 0.97;
}

export function precisionOf(t: Trace): number | null {
  if (!t.measured || t.progress === 0) return null;
  const mean = t.deviation / t.progress;
  return Math.min(1, Math.max(0, 1 - Math.max(0, mean - SLACK) / (TOLERANCE - SLACK)));
}

export function keyboardStep(t: Trace, amount: number): Trace {
  return { ...beginStroke(t), progress: Math.min(1, t.progress + amount), measured: false };
}

/** Moves the trace forward if the pointer is near the line and ahead of the progress. */
export function follow(t: Trace, guide: Point[], pointer: Point): Trace {
  const hit = nearest(guide, pointer, t.progress, Math.min(1, t.progress + REACH));
  if (hit.distance > TOLERANCE || hit.at <= t.progress) return t;
  return { ...t, progress: hit.at, deviation: t.deviation + (hit.at - t.progress) * hit.distance };
}

/** `follow` over a whole pointer move, so quick moves do not skip the line. */
export function followSegment(t: Trace, guide: Point[], from: Point, to: Point): Trace {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4));
  let trace = t;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    trace = follow(trace, guide, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
  }
  return trace;
}

function nearest(guide: Point[], p: Point, min: number, max: number): { at: number; distance: number } {
  const lengths = guide.slice(1).map((b, i) => Math.hypot(b.x - guide[i].x, b.y - guide[i].y));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let best = { at: min, distance: Infinity };
  let before = 0;
  lengths.forEach((length, i) => {
    const [a, b] = [guide[i], guide[i + 1]];
    const lo = Math.max(before, min * total);
    const hi = Math.min(before + length, max * total);
    if (hi >= lo && length > 0) {
      const along = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length;
      const s = Math.min(hi - before, Math.max(lo - before, along));
      const distance = Math.hypot(a.x + ((b.x - a.x) * s) / length - p.x, a.y + ((b.y - a.y) * s) / length - p.y);
      if (distance < best.distance) best = { at: (before + s) / total, distance };
    }
    before += length;
  });
  return best;
}
