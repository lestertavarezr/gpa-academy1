/** Small deterministic noise toolkit: the anatomy looks the same on every load. */

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Smooth value noise, -1..1. */
export function noise(x: number, y: number, z = 0): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const layer = (dz: number) =>
    mix(
      mix(hash(i, j, k + dz), hash(i + 1, j, k + dz), u),
      mix(hash(i, j + 1, k + dz), hash(i + 1, j + 1, k + dz), u),
      v,
    );
  return mix(layer(0), layer(1), w) * 2 - 1;
}

/** Distances to the two nearest cell centres; cells look like fat lobules. */
export function cells(x: number, y: number): { near: number; next: number; id: number } {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [near, next, id] = [9, 9, 0];
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const [cx, cy] = [i + a, j + b];
      const d = Math.hypot(cx + 0.15 + 0.7 * hash(cx, cy, 1) - x, cy + 0.15 + 0.7 * hash(cx, cy, 2) - y);
      if (d < near) [near, next, id] = [d, near, hash(cx, cy, 3)];
      else if (d < next) next = d;
    }
  }
  return { near, next, id };
}
