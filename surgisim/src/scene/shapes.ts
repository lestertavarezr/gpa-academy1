import { BufferAttribute, BufferGeometry, CatmullRomCurve3, SphereGeometry, Vector3 } from 'three';
import { cells, noise, smoothstep } from './noise';
import { useSim } from '../ui/store';
import type { Vec3 } from './registry';

/** Light graphics use coarser meshes. The scene is rebuilt when the setting changes. */
export const fine = (n: number) => (useSim.getState().detailed ? n : Math.ceil(n * 0.6));

export const curve = (points: Vec3[]) => new CatmullRomCurve3(points.map((p) => new Vector3(...p)));

/**
 * Tube whose radius changes along `t` (0..1 of its length) and around `angle`.
 * Ends are closed, so a cut vessel leaves a rounded stump.
 */
export function organTube(
  path: CatmullRomCurve3,
  radius: (t: number, angle: number) => number,
  { from = 0, to = 1, segments: lengthwise = 72, sides: across = 22 } = {},
): BufferGeometry {
  const segments = fine(lengthwise);
  const sides = fine(across);
  const frames = path.computeFrenetFrames(200);
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const cap = 4;
  const rows = segments + cap * 2;
  for (let i = 0; i <= rows; i++) {
    // The first and last rows round the end off.
    const inner = Math.min(segments, Math.max(0, i - cap));
    const t = from + ((to - from) * inner) / segments;
    const out = i < cap ? cap - i : i > segments + cap ? i - segments - cap : 0;
    const angleOut = ((out / cap) * Math.PI) / 2;
    const p = path.getPointAt(t);
    const f = Math.round(t * 200);
    const tangent = path.getTangentAt(t);
    const base = radius(t, 0);
    p.addScaledVector(tangent, (i < cap ? -1 : 1) * Math.sin(angleOut) * base * 0.55);
    for (let j = 0; j <= sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      const r = radius(t, angle) * Math.cos(angleOut);
      const v = p
        .clone()
        .addScaledVector(frames.normals[f], Math.cos(angle) * r)
        .addScaledVector(frames.binormals[f], Math.sin(angle) * r);
      position.push(v.x, v.y, v.z);
      uv.push(j / sides, t);
      if (i < rows && j < sides) {
        const a = i * (sides + 1) + j;
        const b = a + sides + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Join the lighting across the seam.
  const n = g.attributes.normal;
  for (let i = 0; i <= rows; i++) {
    const [a, b] = [i * (sides + 1), i * (sides + 1) + sides];
    const v = new Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** Interpolates a radius profile given as [t, radius] pairs. */
export function profile(stops: [number, number][]): (t: number) => number {
  return (t) => {
    const i = Math.max(
      1,
      stops.findIndex(([at]) => at >= t),
    );
    const [[a, ra], [b, rb]] = [stops[i - 1], stops[i]];
    return ra + (rb - ra) * smoothstep(a, b, t);
  };
}

/** Lobulated fat over a rectangle; creases are darkened in the vertex colours. */
export function fatSheet(o: {
  x: [number, number];
  y: [number, number];
  columns: number;
  rows: number;
  lobe: number;
  relief: number;
  base: (x: number, y: number) => number;
  /** 0..1 opacity; triangles that are fully clear are dropped. */
  alpha?: (x: number, y: number) => number;
  /** 0..1 share of fat; the rest is smooth serosa. */
  fat?: (x: number, y: number) => number;
}): BufferGeometry {
  const columns = fine(o.columns);
  const rows = fine(o.rows);
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const opacity: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const x = o.x[0] + ((o.x[1] - o.x[0]) * i) / columns;
      const y = o.y[0] + ((o.y[1] - o.y[0]) * j) / rows;
      const [wx, wy] = [x + 0.18 * noise(x * 2, y * 2, 5), y + 0.18 * noise(x * 2, y * 2, 9)];
      const big = cells(wx / o.lobe, wy / o.lobe);
      const small = cells((wx / o.lobe) * 2.3 + 40, (wy / o.lobe) * 2.3);
      const dome = Math.sqrt(Math.max(0, 1 - (big.near / 0.95) ** 2));
      const pebble = Math.sqrt(Math.max(0, 1 - (small.near / 0.95) ** 2));
      const fat = o.fat ? o.fat(x, y) : 1;
      position.push(x, y, o.base(x, y) + fat * o.relief * (dome * (0.7 + 0.6 * big.id) + 0.34 * pebble));
      const crease =
        smoothstep(0, 0.5, big.next - big.near) * (0.6 + 0.4 * smoothstep(0, 0.45, small.next - small.near));
      const shade = 0.5 + 0.5 * crease;
      const warm = 0.88 + 0.12 * big.id;
      const [r, green, b] = [
        0.93 * shade,
        0.62 * shade * warm * (0.8 + 0.2 * crease),
        0.2 * shade * (0.5 + 0.5 * crease),
      ];
      const blend = (f: number, serosa: number) => serosa + (f - serosa) * fat;
      const a = o.alpha ? o.alpha(x, y) : 1;
      opacity.push(a);
      color.push(blend(r, 0.42), blend(green, 0.13), blend(b, 0.1), a);
      if (i < columns && j < rows) {
        const a0 = j * (columns + 1) + i;
        const b0 = a0 + columns + 1;
        index.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 4));
  g.setAttribute(
    'uv',
    new BufferAttribute(
      new Float32Array(position.filter((_, i) => i % 3 !== 2)).map((v) => v / 3),
      2,
    ),
  );
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    if (opacity[a] > 0.01 || opacity[b] > 0.01 || opacity[c] > 0.01) kept.push(a, b, c);
  }
  g.setIndex(kept);
  g.computeVertexNormals();
  return g;
}

export function liverShape(): BufferGeometry {
  const g = new SphereGeometry(1, fine(120), fine(80));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const swell = 1 + 0.05 * noise(x * 2.2, y * 2.2, z * 2.2) + 0.012 * noise(x * 7, y * 7, z * 7);
    // Full dome above, thin wavy margin below.
    const under = y < 0 ? 0.5 + 0.07 * noise(x * 3.5, 3) : 1;
    const notch = 0.16 * Math.exp(-((x + 0.32) ** 2) / 0.02) * smoothstep(0.1, -0.6, y);
    p.setXYZ(i, x * swell, y * swell * under + notch, z * swell);
  }
  g.computeVertexNormals();
  return g;
}

/** Right posterior part of the liver, with the sulcus of Rouvière on its near face. */
export function rightLobe(): BufferGeometry {
  const g = new SphereGeometry(1, fine(120), fine(100));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const line = y + 0.35 - 0.25 * (x - 0.3) - 0.03 * noise(x * 6, 2);
    const groove = Math.exp(-(line ** 2) / 0.0035) * smoothstep(-0.35, 0.05, x) * smoothstep(0.1, 0.5, z);
    const r = 1 + 0.05 * noise(x * 2.4, y * 2.4, z * 2.4 + 9) - 0.16 * groove;
    p.setXYZ(i, x * r, y * r, z * r);
  }
  g.computeVertexNormals();
  return g;
}
