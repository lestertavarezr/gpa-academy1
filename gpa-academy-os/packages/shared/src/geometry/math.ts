/** Geometría 2D en milímetros. Toda la simulación usa estas funciones puras. */
export interface Vec2 { x: number; y: number }

export const v = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const mid = (a: Vec2, b: Vec2): Vec2 => lerp(a, b, 0.5);
export const norm = (a: Vec2): Vec2 => { const l = len(a); return l < 1e-12 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l }; };
export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const rad = (d: number): number => (d * Math.PI) / 180;
export const deg = (r: number): number => (r * 180) / Math.PI;
export const fromAngle = (a: number, l = 1): Vec2 => ({ x: Math.cos(a) * l, y: Math.sin(a) * l });
export const angleOf = (a: Vec2): number => Math.atan2(a.y, a.x);

export function rotate(p: Vec2, angle: number, pivot: Vec2 = { x: 0, y: 0 }): Vec2 {
  const c = Math.cos(angle), s = Math.sin(angle);
  const dx = p.x - pivot.x, dy = p.y - pivot.y;
  return { x: pivot.x + dx * c - dy * s, y: pivot.y + dx * s + dy * c };
}

/** Ángulo (0..π) entre dos vectores. */
export function angleBetween(a: Vec2, b: Vec2): number {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1));
}

/** Ángulo (0..π/2) entre dos rectas no orientadas (0 = paralelas). */
export function lineAngle(a: Vec2, b: Vec2): number {
  const t = angleBetween(a, b);
  return Math.min(t, Math.PI - t);
}

export function polygonArea(poly: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p.x * q.y - q.x * p.y; }
  return s / 2;
}

export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function bbox(poly: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of poly) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  return { minX, minY, maxX, maxY };
}

/** Polígono regular aproximando un círculo. */
export function circlePoly(c: Vec2, r: number, n = 48): Vec2[] {
  return Array.from({ length: n }, (_, i) => ({ x: c.x + r * Math.cos((2 * Math.PI * i) / n), y: c.y + r * Math.sin((2 * Math.PI * i) / n) }));
}

/** Sector circular (centro, radio, de a0 a a1) como polígono. */
export function sectorPoly(c: Vec2, r: number, a0: number, a1: number, n = 24): Vec2[] {
  const pts: Vec2[] = [c];
  for (let i = 0; i <= n; i++) pts.push(add(c, fromAngle(a0 + ((a1 - a0) * i) / n, r)));
  return pts;
}

/**
 * Fracción del polígono `target` cubierta por la unión de `pieces`, por muestreo en rejilla.
 * Determinista: la misma entrada da siempre el mismo número (importa porque el servidor
 * vuelve a calcular el puntaje).
 */
export function coverage(target: Vec2[], pieces: Vec2[][], step = 0.5): number {
  const b = bbox(target);
  let total = 0, hit = 0;
  for (let x = b.minX + step / 2; x < b.maxX; x += step) {
    for (let y = b.minY + step / 2; y < b.maxY; y += step) {
      const p = { x, y };
      if (!pointInPolygon(p, target)) continue;
      total++;
      for (const q of pieces) if (pointInPolygon(p, q)) { hit++; break; }
    }
  }
  return total === 0 ? 0 : hit / total;
}

/** Intersección propia de dos segmentos (sin contar extremos compartidos tangentes). */
export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(sub(b, a), sub(c, a)), d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c)), d4 = cross(sub(d, c), sub(b, c));
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function polylineLength(pts: Vec2[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** Punto a una fracción t (0..1) de la longitud de una polilínea. */
export function pointAlong(pts: Vec2[], t: number): Vec2 {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  const total = polylineLength(pts);
  let target = clamp(t, 0, 1) * total;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (target <= l || i === pts.length - 1) return lerp(pts[i - 1], pts[i], l === 0 ? 0 : clamp(target / l, 0, 1));
    target -= l;
  }
  return pts[pts.length - 1];
}

/** Subpolilínea desde el inicio hasta la fracción t. */
export function polylinePrefix(pts: Vec2[], t: number): Vec2[] {
  if (pts.length < 2) return pts;
  const total = polylineLength(pts);
  let target = clamp(t, 0, 1) * total;
  const out: Vec2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (target >= l) { out.push(pts[i]); target -= l; }
    else { out.push(lerp(pts[i - 1], pts[i], l === 0 ? 0 : target / l)); break; }
  }
  return out;
}

export const round = (x: number, d = 1): number => { const k = 10 ** d; return Math.round(x * k) / k; };
