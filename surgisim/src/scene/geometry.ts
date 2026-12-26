import { CatmullRomCurve3, Vector3 } from 'three';
import type { Guide, SceneData, Tube } from './registry';

export const curveOf = (tube: Tube) => new CatmullRomCurve3(tube.points.map((p) => new Vector3(...p)));

/** The stretch of a curve between `from` and `to` (0..1 of its length). */
export function stretch(curve: CatmullRomCurve3, from: number, to: number): CatmullRomCurve3 {
  const n = 24;
  return new CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => curve.getPointAt(from + ((to - from) * i) / n)));
}

/** Points of a guide line in scene space; across the tube when it cuts one. */
export function guidePoints(scene: SceneData, guide: Guide): Vector3[] {
  if ('points' in guide.path) {
    return new CatmullRomCurve3(guide.path.points.map((p) => new Vector3(...p))).getSpacedPoints(24);
  }
  const tube = scene.tubes[guide.path.tube];
  const curve = curveOf(tube);
  const center = curve.getPointAt(guide.path.at);
  const tangent = curve.getTangentAt(guide.path.at);
  const across = new Vector3(-tangent.y, tangent.x, 0).normalize();
  const reach = tube.radius + 0.24;
  const front = new Vector3(0, 0, tube.radius + 0.06);
  return Array.from({ length: 9 }, (_, i) =>
    center
      .clone()
      .add(front)
      .addScaledVector(across, reach * (1 - i / 4)),
  );
}

export const NAVEL = { x: 0, y: -0.42 };

/** Height of the abdominal wall: rounded flanks, costal margin and navel. */
export function skinHeight(x: number, y: number): number {
  const flanks = -1.5 * (Math.abs(x) / 3.6) ** 2.4;
  const ribs = 0.28 / (1 + Math.exp(-5 * (y - 2.3 + 0.75 * Math.abs(x))));
  const navel = -0.22 * Math.exp(-((x - NAVEL.x) ** 2 + (y - NAVEL.y) ** 2) / 0.012);
  return flanks + ribs + navel;
}

/** Progress 0..1 along evenly spaced points. */
export function pointAt(points: Vector3[], progress: number): Vector3 {
  const k = progress * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(k));
  return points[i].clone().lerp(points[i + 1], k - i);
}
