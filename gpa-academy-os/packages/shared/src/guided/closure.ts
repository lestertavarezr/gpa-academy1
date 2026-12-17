import { applyToPoly, type FlapDesign } from '../flaps/types';
import { pointInPolygon, bbox, type Vec2 } from '../geometry/math';

/** Piel que queda abierta (defecto donante) tras mover el colgajo, y la línea sobre la que se cierra. */
export interface DonorClosure {
  /** Contorno (envolvente convexa) de la zona descubierta. */
  hull: Vec2[];
  /** Extremos de la línea de cierre (eje mayor). */
  a: Vec2;
  b: Vec2;
  /** Centro y dirección perpendicular a la línea de cierre (por donde se juntan los bordes). */
  center: Vec2;
  minor: Vec2;
  /** Semiancho de la zona abierta (mm). */
  half: number;
}

function hullOf(pts: Vec2[]): Vec2[] {
  const p = [...pts].sort((u, v) => (u.x === v.x ? u.y - v.y : u.x - v.x));
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Vec2[] = [], up: Vec2[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/**
 * Zona de piel que el colgajo deja descubierta: puntos de la posición de origen del colgajo que no quedan cubiertos
 * por ninguna pieza ya movida. Si es pequeña (p. ej. Z-plastia, donde los triángulos se intercambian) no hay nada que cerrar.
 */
export function donorClosure(design: FlapDesign, step = 1): DonorClosure | null {
  if (design.skin) return null; // los colgajos cubren el lecho deformado (Z-plastia): no queda defecto donante
  const moved = design.pieces.map((p) => applyToPoly(p.poly, p.transform, 1));
  const open: Vec2[] = [];
  let srcArea = 0, openArea = 0;
  for (const pc of design.pieces) {
    const b = bbox(pc.poly);
    for (let y = b.minY + step / 2; y < b.maxY; y += step) for (let x = b.minX + step / 2; x < b.maxX; x += step) {
      const q = { x, y };
      if (!pointInPolygon(q, pc.poly)) continue;
      srcArea++;
      if (!moved.some((m) => pointInPolygon(q, m))) { open.push(q); openArea++; }
    }
  }
  if (open.length < 12 || openArea / Math.max(1, srcArea) < 0.2) return null;
  const c = open.reduce((a, q) => ({ x: a.x + q.x / open.length, y: a.y + q.y / open.length }), { x: 0, y: 0 });
  let sxx = 0, syy = 0, sxy = 0;
  for (const q of open) { const dx = q.x - c.x, dy = q.y - c.y; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const u = { x: Math.cos(th), y: Math.sin(th) }, v = { x: -Math.sin(th), y: Math.cos(th) };
  let u0 = Infinity, u1 = -Infinity, half = 0;
  for (const q of open) { const du = (q.x - c.x) * u.x + (q.y - c.y) * u.y, dv = (q.x - c.x) * v.x + (q.y - c.y) * v.y; u0 = Math.min(u0, du); u1 = Math.max(u1, du); half = Math.max(half, Math.abs(dv)); }
  return {
    hull: hullOf(open), a: { x: c.x + u.x * u0, y: c.y + u.y * u0 }, b: { x: c.x + u.x * u1, y: c.y + u.y * u1 },
    center: c, minor: v, half: Math.max(half, 1),
  };
}

/** Contorno de la zona abierta cuando el cierre lleva una fracción `t` (0 = abierta, 1 = cerrada en una línea). */
export function closingHull(d: DonorClosure, t: number): Vec2[] {
  const u = { x: d.b.x - d.a.x, y: d.b.y - d.a.y };
  const ul = Math.hypot(u.x, u.y) || 1;
  const ux = u.x / ul, uy = u.y / ul;
  return d.hull.map((p) => {
    const dx = p.x - d.center.x, dy = p.y - d.center.y;
    const du = dx * ux + dy * uy, dv = dx * d.minor.x + dy * d.minor.y;
    const k = 1 - Math.max(0, Math.min(1, t));
    return { x: d.center.x + ux * du + d.minor.x * dv * k, y: d.center.y + uy * du + d.minor.y * dv * k };
  });
}

/** Puntos de sutura a lo largo de la línea de cierre (separados ~`spacing` mm), con la normal hacia fuera de la línea. */
export function closureStitches(d: DonorClosure, spacing = 6): { p: Vec2; normal: Vec2 }[] {
  const len = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
  const n = Math.max(2, Math.round(len / spacing));
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return { p: { x: d.a.x + (d.b.x - d.a.x) * t, y: d.a.y + (d.b.y - d.a.y) * t }, normal: d.minor };
  });
}
