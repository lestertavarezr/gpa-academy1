import Delaunator from 'delaunator';
import { dist, pointInPolygon, polygonArea, type Vec2 } from '@gpa/shared';

export interface Tess { pts: Vec2[]; tris: number[]; boundary: number[] }

/** Densifica el contorno cerrado de un polígono con puntos separados como máximo `step` mm. */
export function densify(poly: Vec2[], step: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

/**
 * Triangula un polígono con puntos interiores para que la lámina de tejido pueda adaptarse a una superficie curva:
 * contorno densificado + rejilla interior, triangulación de Delaunay y descarte de triángulos fuera del polígono.
 */
export function tessellate(poly: Vec2[], step = 1.1): Tess {
  const rim = densify(poly, step);
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pts: Vec2[] = [...rim];
  const clearance = step * 0.6;
  for (let y = minY + step / 2; y < maxY; y += step) {
    for (let x = minX + step / 2; x < maxX; x += step) {
      const p = { x, y };
      if (!pointInPolygon(p, poly)) continue;
      let near = Infinity;
      for (const r of rim) near = Math.min(near, dist(p, r));
      if (near >= clearance) pts.push(p);
    }
  }
  const d = Delaunator.from(pts, (p) => p.x, (p) => p.y);
  const tris: number[] = [];
  const sgn = polygonArea(poly) >= 0 ? 1 : -1;
  for (let t = 0; t < d.triangles.length; t += 3) {
    const a = d.triangles[t], b = d.triangles[t + 1], c = d.triangles[t + 2];
    const cen = { x: (pts[a].x + pts[b].x + pts[c].x) / 3, y: (pts[a].y + pts[b].y + pts[c].y) / 3 };
    if (!pointInPolygon(cen, poly)) continue;
    // Orientación antihoraria vista desde +n.
    const area = (pts[b].x - pts[a].x) * (pts[c].y - pts[a].y) - (pts[b].y - pts[a].y) * (pts[c].x - pts[a].x);
    if (area * sgn * sgn >= 0) tris.push(a, b, c); else tris.push(a, c, b);
  }
  return { pts, tris, boundary: rim.map((_, i) => i) };
}
