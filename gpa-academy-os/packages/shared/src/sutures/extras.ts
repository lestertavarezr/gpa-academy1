import { bandScore } from '../common/score';
import type { Control } from '../common/types';
import { segmentsIntersect, type Vec2 } from '../geometry/math';

/** Control agregado: promedia el crédito de cada pasada (las que faltan cuentan 0). */
export function aggControl(c: { id: string; label: string; unit: string; full: number; zero: number; errors: (number | null)[]; advice: string; area: string; target?: number }): Control {
  const present = c.errors.filter((e): e is number => e !== null);
  const mean = present.length ? present.reduce((s, e) => s + e, 0) / present.length : null;
  const score = c.errors.length === 0 ? 0 : c.errors.reduce<number>((s, e) => s + (e === null ? 0 : bandScore(e, c.full, c.zero)), 0) / c.errors.length;
  return { id: c.id, label: c.label, unit: c.unit, measured: mean, target: c.target ?? 0, error: mean ?? c.zero, full: c.full, zero: c.zero, score, achieved: score >= 0.8, advice: c.advice, area: c.area };
}

/** Número de pares de segmentos (entrada→salida) que se cruzan sobre la superficie. */
export function countCrossings(segs: { a: Vec2; b: Vec2 }[]): number {
  let n = 0;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (segmentsIntersect(segs[i].a, segs[i].b, segs[j].a, segs[j].b)) n++;
  return n;
}

/** Diferencia angular envuelta a (−180, 180]. */
export const wrapDeg = (d: number): number => { let x = ((d + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };
