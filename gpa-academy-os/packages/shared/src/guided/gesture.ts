import { dist, len, sub, type Vec2 } from '../geometry/math';
import type { Transform } from '../flaps/types';

/** Longitud total de una polilínea. */
export function polyLength(pts: Vec2[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** Punto a una distancia `s` (mm) del inicio de la polilínea. */
export function pointAtLength(pts: Vec2[], s: number): Vec2 {
  if (pts.length === 0) return { x: 0, y: 0 };
  let rest = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (rest <= d || i === pts.length - 1) { const t = d < 1e-9 ? 0 : Math.min(1, rest / d); return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; }
    rest -= d;
  }
  return pts[pts.length - 1];
}

/** Subpolilínea desde el inicio hasta la longitud `s`. */
export function polyUpTo(pts: Vec2[], s: number): Vec2[] {
  const out: Vec2[] = [pts[0]];
  let rest = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (rest >= d) { out.push(pts[i]); rest -= d; if (rest <= 1e-9) break; continue; }
    out.push(pointAtLength([pts[i - 1], pts[i]], rest));
    break;
  }
  return out;
}

/** Punto más cercano de la polilínea a `p`: distancia al trazo y longitud recorrida hasta él. */
export function nearestOnPolyline(pts: Vec2[], p: Vec2): { dist: number; s: number } {
  let best = { dist: Infinity, s: 0 }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], ab = sub(b, a), l2 = ab.x * ab.x + ab.y * ab.y;
    const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2));
    const q = { x: a.x + ab.x * t, y: a.y + ab.y * t };
    const d = dist(p, q);
    if (d < best.dist) best = { dist: d, s: acc + len(ab) * t };
    acc += len(ab);
  }
  return best;
}

/**
 * Avance de un corte guiado: el bisturí solo progresa si queda cerca del trazo
 * (tolerancia en mm) y no avanza más de `maxStep` mm por movimiento (no se salta un tramo). Nunca retrocede.
 */
export function advanceTrace(pts: Vec2[], progress: number, pointer: Vec2, tol = 3.5, maxStep = 7): number {
  const total = polyLength(pts);
  const hit = nearestOnPolyline(pts, pointer);
  if (hit.dist > tol) return progress;
  if (hit.s <= progress) return progress;
  if (hit.s > progress + maxStep) return progress; // no se puede saltar un tramo sin recorrerlo
  return Math.min(total, hit.s);
}

/** Diferencia angular (−π, π] entre dos ángulos: permite acumular un giro continuo. */
export function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Fracción (0..1) de una transferencia que corresponde al desplazamiento acumulado del puntero.
 * Giro: ángulo acumulado / ángulo total (con su signo). Traslación: proyección sobre el vector.
 */
export function transferFraction(kind: 'rotate' | 'translate', accumulated: number, total: number): number {
  if (Math.abs(total) < 1e-9) return 0;
  return Math.max(0, Math.min(1, accumulated / total));
}

/** Reparte hasta `max` puntos de sutura sobre los contornos de las piezas ya movidas, separados al menos `spacing` mm. */
export function stitchTargets(outlines: Vec2[][], spacing = 7, max = 12): { p: Vec2; normal: Vec2 }[] {
  const out: { p: Vec2; normal: Vec2 }[] = [];
  for (const poly of outlines) {
    const n = poly.length;
    // Orientación para sacar la normal hacia fuera.
    let area = 0;
    for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
    const sgn = area >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], l = dist(a, b);
      if (l < 1e-6) continue;
      const steps = Math.max(1, Math.round(l / spacing));
      const nx = (b.y - a.y) / l * sgn, ny = -(b.x - a.x) / l * sgn;
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        if (out.every((q) => dist(q.p, p) >= spacing * 0.55)) out.push({ p, normal: { x: nx, y: ny } });
      }
    }
  }
  if (out.length <= max) return out;
  // Si sobran, se queda con una muestra uniforme.
  const step = out.length / max;
  return Array.from({ length: max }, (_, i) => out[Math.floor(i * step)]);
}

/**
 * Arrastre de un colgajo: devuelve una función que, dado el punto actual del puntero (plano de la figura, mm),
 * entrega la fracción (0..1) de la transferencia. Giro: ángulo acumulado alrededor del pivote (continuo, reversible);
 * avance: proyección del desplazamiento sobre el vector.
 */
export function transferDrag(t: Transform, startK: number, startPt: Vec2): (pt: Vec2) => number {
  let acc = 0;
  let last = t.kind === 'rotate' ? Math.atan2(startPt.y - t.pivot.y, startPt.x - t.pivot.x) : 0;
  return (pt) => {
    let frac: number;
    if (t.kind === 'rotate') {
      const a = Math.atan2(pt.y - t.pivot.y, pt.x - t.pivot.x);
      acc += angleDelta(last, a); last = a;
      frac = startK + acc / t.angle;
    } else {
      const l = Math.hypot(t.vec.x, t.vec.y) || 1;
      frac = startK + ((pt.x - startPt.x) * t.vec.x + (pt.y - startPt.y) * t.vec.y) / (l * l);
    }
    return Math.max(0, Math.min(1, frac));
  };
}
