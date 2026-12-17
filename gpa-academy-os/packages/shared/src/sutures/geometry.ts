import { add, circlePoly, lerp, v, type Vec2 } from '../geometry/math';
import type { PassSpec, SPass } from './types';

export const WOUND_HALF = 20;
/** Separación inicial entre bordes (mm de la figura). */
export const GAP0 = 6;
export const EDGE = GAP0 / 2;
export const sideOf = (p: Vec2): 1 | -1 => (p.y >= 0 ? 1 : -1);
/** Distancia al borde medida desde el borde de la herida con la separación inicial. */
export const edgeDistance = (p: Vec2): number => Math.abs(p.y) - EDGE;

export function referencePass(s: PassSpec): SPass {
  const entry = v(s.x, s.dir * (EDGE + s.dEntry));
  const exitSide = s.cross ? -s.dir : s.dir;
  const exit = v(s.x + s.dx, exitSide * (EDGE + s.dExit));
  return { entry, exit, angle: s.angle, depth: s.depth };
}

/**
 * Trayecto de la aguja en 3D (x, y del plano; z = altura, negativa bajo la piel).
 * La curvatura depende del ángulo del modelo: ángulo alto, arco más abrupto.
 */
export function needlePath(p: SPass, n = 28): { x: number; y: number; z: number }[] {
  const shape = 1.5 - (Math.max(10, Math.min(90, p.angle)) / 90) * 0.9;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const q = lerp(p.entry, p.exit, t);
    return { x: q.x, y: q.y, z: -p.depth * Math.pow(Math.sin(Math.PI * t), shape) };
  });
}

/** Círculo de la bolsa de tabaco. */
export function circleRing(radius: number): Vec2[] { return circlePoly(v(0, 0), radius, 64); }
export const polar = (r: number, deg: number): Vec2 => add(v(0, 0), v(r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)));
