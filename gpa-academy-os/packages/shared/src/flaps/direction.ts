import { angleDelta } from '../guided/gesture';
import { dist, polygonArea, sub, type Vec2 } from '../geometry/math';
import type { FlapDesign, FlapModel, Transform } from './types';

/** Giro (rad) del polígono abierto alrededor del pivote: suma de los cambios de ángulo; null si pasa por el pivote (dirección indefinida). */
function windingAbout(pivot: Vec2, path: Vec2[]): number | null {
  let sum = 0;
  for (let i = 0; i < path.length; i++) {
    if (dist(path[i], pivot) < 1) return null;
    if (i > 0) sum += angleDelta(Math.atan2(path[i - 1].y - pivot.y, path[i - 1].x - pivot.x), Math.atan2(path[i].y - pivot.y, path[i].x - pivot.x));
  }
  return sum;
}

/**
 * Sentido en que debe recorrerse una incisión para que coincida con el movimiento del colgajo:
 * giro → el mismo sentido (horario/antihorario) que el giro del colgajo; avance → en la dirección del avance.
 * Devuelve la polilínea invertida si hacía falta; si la dirección no está definida, la deja como estaba.
 */
export function orientIncision(line: Vec2[], t: Transform): Vec2[] {
  if (line.length < 2) return line;
  const closed = dist(line[0], line[line.length - 1]) < 1e-6;
  let wrong = false;
  if (t.kind === 'rotate') {
    if (closed) { const a = polygonArea(line.slice(0, -1)); wrong = a !== 0 && Math.sign(a) !== Math.sign(t.angle); }
    else { const w = windingAbout(t.pivot, line); wrong = w !== null && Math.abs(w) > 0.2 && Math.sign(w) !== Math.sign(t.angle); }
  } else if (!closed) {
    const d = sub(line[line.length - 1], line[0]);
    wrong = d.x * t.vec.x + d.y * t.vec.y < 0;
  }
  return wrong ? [...line].reverse() : line;
}

/** Orienta todas las incisiones de un diseño según el movimiento de su colgajo (la i-ésima incisión con la i-ésima pieza, o la primera). */
export function orientDesign(d: FlapDesign | null): FlapDesign | null {
  if (!d) return d;
  const t = (i: number) => (d.pieces[i] ?? d.pieces[0]).transform;
  return { ...d, incisions: d.incisions.map((l, i) => orientIncision(l, t(i))) };
}

/** Modelo con las incisiones orientadas en el sentido del movimiento del colgajo. */
export const withOrientedIncisions = (m: FlapModel): FlapModel => ({ ...m, design: (marks, p) => orientDesign(m.design(marks, p)) });
