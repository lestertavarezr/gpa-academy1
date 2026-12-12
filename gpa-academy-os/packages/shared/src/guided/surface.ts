/**
 * Superficie de apoyo para la práctica guiada: un mapa de alturas muestreado sobre una malla 3D
 * (p. ej. la mejilla de un escaneo de cabeza) en el marco tangente de un punto ancla.
 * Todo son funciones puras sobre arrays; no depende de three.
 */
export type V3 = [number, number, number];

export interface Frame { o: V3; e1: V3; e2: V3; n: V3 }

const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * Marco tangente en el vértice más cercano a `target`: la normal es el promedio de las normales
 * vecinas, e2 apunta hacia `up` proyectado en el plano tangente y e1 completa la base (derecha).
 */
export function makeFrame(positions: ArrayLike<number>, normals: ArrayLike<number>, target: V3, up: V3 = [0, 1, 0], radius = 0.35): Frame {
  const n = positions.length / 3;
  let best = 0, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const d = (positions[i * 3] - target[0]) ** 2 + (positions[i * 3 + 1] - target[1]) ** 2 + (positions[i * 3 + 2] - target[2]) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  const o: V3 = [positions[best * 3], positions[best * 3 + 1], positions[best * 3 + 2]];
  const acc: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const d = (positions[i * 3] - o[0]) ** 2 + (positions[i * 3 + 1] - o[1]) ** 2 + (positions[i * 3 + 2] - o[2]) ** 2;
    if (d <= radius * radius) { acc[0] += normals[i * 3]; acc[1] += normals[i * 3 + 1]; acc[2] += normals[i * 3 + 2]; }
  }
  const nn = norm3(acc);
  const e2raw = sub3(up, [nn[0] * dot3(up, nn), nn[1] * dot3(up, nn), nn[2] * dot3(up, nn)]);
  const e2 = norm3(e2raw);
  const e1 = norm3(cross3(e2, nn));
  return { o, e1, e2, n: nn };
}

export interface HeightField {
  /** Semiancho del área muestreada (unidades de la malla). */
  half: number;
  /** Celdas por lado. */
  size: number;
  /** Altura sobre el plano tangente (a lo largo de n). */
  h: Float32Array;
  /** UV de la malla en cada celda (2 valores por celda). */
  uv: Float32Array;
  /** 1 si la celda quedó cubierta por la malla. */
  ok: Uint8Array;
}

/** Rasteriza los triángulos que miran hacia +n y se queda con la superficie más alta por celda. */
export function buildHeightField(positions: ArrayLike<number>, uvs: ArrayLike<number>, index: ArrayLike<number>, frame: Frame, half: number, size = 192): HeightField {
  const h = new Float32Array(size * size).fill(-Infinity);
  const uv = new Float32Array(size * size * 2);
  const ok = new Uint8Array(size * size);
  const cell = (2 * half) / size;
  const toFrame = (i: number): [number, number, number] => {
    const d = sub3([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], frame.o);
    return [dot3(d, frame.e1), dot3(d, frame.e2), dot3(d, frame.n)];
  };
  for (let t = 0; t + 2 < index.length; t += 3) {
    const ia = index[t], ib = index[t + 1], ic = index[t + 2];
    const a = toFrame(ia), b = toFrame(ib), c = toFrame(ic);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); // área con signo en el plano
    if (Math.abs(nz) < 1e-12) continue;
    const minX = Math.min(a[0], b[0], c[0]), maxX = Math.max(a[0], b[0], c[0]);
    const minY = Math.min(a[1], b[1], c[1]), maxY = Math.max(a[1], b[1], c[1]);
    if (maxX < -half || minX > half || maxY < -half || minY > half) continue;
    const i0 = Math.max(0, Math.floor((minX + half) / cell)), i1 = Math.min(size - 1, Math.floor((maxX + half) / cell));
    const j0 = Math.max(0, Math.floor((minY + half) / cell)), j1 = Math.min(size - 1, Math.floor((maxY + half) / cell));
    for (let j = j0; j <= j1; j++) {
      const py = -half + (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        const px = -half + (i + 0.5) * cell;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / nz;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / nz;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
        const k = j * size + i;
        if (z > h[k]) {
          h[k] = z; ok[k] = 1;
          uv[k * 2] = w0 * uvs[ia * 2] + w1 * uvs[ib * 2] + w2 * uvs[ic * 2];
          uv[k * 2 + 1] = w0 * uvs[ia * 2 + 1] + w1 * uvs[ib * 2 + 1] + w2 * uvs[ic * 2 + 1];
        }
      }
    }
  }
  fillHoles(h, uv, ok, size);
  return { half, size, h, uv, ok };
}

/** Rellena celdas sin datos con el promedio de las vecinas (varias pasadas). */
function fillHoles(h: Float32Array, uv: Float32Array, ok: Uint8Array, size: number): void {
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    const add: [number, number, number, number][] = [];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const k = j * size + i;
      if (ok[k]) continue;
      let s = 0, u = 0, w = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= size || jj >= size) continue;
        const kk = jj * size + ii;
        if (ok[kk]) { s += h[kk]; u += uv[kk * 2]; w += uv[kk * 2 + 1]; c++; }
      }
      if (c) add.push([k, s / c, u / c, w / c]);
    }
    for (const [k, s, u, w] of add) { h[k] = s; uv[k * 2] = u; uv[k * 2 + 1] = w; ok[k] = 1; changed = true; }
    if (!changed) break;
  }
  for (let k = 0; k < h.length; k++) if (!ok[k]) h[k] = 0;
}

export interface SurfaceSample { z: number; u: number; v: number; gx: number; gy: number }

/** Altura, UV y pendiente (dz/dx, dz/dy) en el punto (x, y) del plano tangente, con interpolación bilineal. */
export function sampleSurface(f: HeightField, x: number, y: number): SurfaceSample {
  const { half, size } = f;
  const cell = (2 * half) / size;
  const fx = Math.min(size - 1.001, Math.max(0, (x + half) / cell - 0.5)), fy = Math.min(size - 1.001, Math.max(0, (y + half) / cell - 0.5));
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  const k00 = j * size + i, k10 = k00 + 1, k01 = k00 + size, k11 = k01 + 1;
  const bil = (a: Float32Array, st = 1, o = 0) => (a[k00 * st + o] * (1 - tx) + a[k10 * st + o] * tx) * (1 - ty) + (a[k01 * st + o] * (1 - tx) + a[k11 * st + o] * tx) * ty;
  const z = bil(f.h);
  const gx = ((f.h[k10] - f.h[k00]) * (1 - ty) + (f.h[k11] - f.h[k01]) * ty) / cell;
  const gy = ((f.h[k01] - f.h[k00]) * (1 - tx) + (f.h[k11] - f.h[k10]) * tx) / cell;
  return { z, u: bil(f.uv, 2, 0), v: bil(f.uv, 2, 1), gx, gy };
}

/** Punto 3D (mundo) a partir de coordenadas del marco (x, y, altura). */
export function toWorld(frame: Frame, x: number, y: number, z: number): V3 {
  return [
    frame.o[0] + frame.e1[0] * x + frame.e2[0] * y + frame.n[0] * z,
    frame.o[1] + frame.e1[1] * x + frame.e2[1] * y + frame.n[1] * z,
    frame.o[2] + frame.e1[2] * x + frame.e2[2] * y + frame.n[2] * z,
  ];
}

/** Coordenadas del marco de un punto del mundo. */
export function fromWorld(frame: Frame, p: V3): V3 {
  const d = sub3(p, frame.o);
  return [dot3(d, frame.e1), dot3(d, frame.e2), dot3(d, frame.n)];
}
