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

// The scene samples these hundreds of thousands of times: no allocations inside.
const fade = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth value noise, -1..1. */
export function noise(x: number, y: number, z = 0): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const u = fade(x - i);
  const v = fade(y - j);
  const w = fade(z - k);
  const near = mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
  if (w === 0) return near * 2 - 1;
  const far = mix(
    mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u),
    mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u),
    v,
  );
  return mix(near, far, w) * 2 - 1;
}

/** Distances to the two nearest cell centres; cells look like fat lobules. */
export function cells(x: number, y: number): { near: number; next: number; id: number } {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let near = Infinity;
  let next = Infinity;
  let nx = 0;
  let ny = 0;
  for (let cx = i - 1; cx <= i + 1; cx++) {
    for (let cy = j - 1; cy <= j + 1; cy++) {
      const dx = cx + 0.15 + 0.7 * hash(cx, cy, 1) - x;
      const dy = cy + 0.15 + 0.7 * hash(cx, cy, 2) - y;
      const d = dx * dx + dy * dy;
      if (d < near) {
        next = near;
        near = d;
        nx = cx;
        ny = cy;
      } else if (d < next) next = d;
    }
  }
  return { near: Math.sqrt(near), next: Math.sqrt(next), id: hash(nx, ny, 3) };
}
