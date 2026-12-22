import * as THREE from 'three';

/** Altura de la piel (mm): función senoidal de pocos milímetros. Los overlays se apoyan sobre ella. */
export function skinHeight(x: number, y: number): number {
  return 0.34 * Math.sin(x * 0.21 + y * 0.13) + 0.24 * Math.sin(y * 0.31 - x * 0.07 + 1.3);
}
/** Cota por encima de la cual se dibujan marcas y overlays. */
export const OVERLAY_Z = 0.78;

export interface SkinMaps { color: THREE.CanvasTexture; rough: THREE.CanvasTexture; normal: THREE.CanvasTexture; size: number }

function mulberry(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Ruido de valor periódico (teselable) con interpolación suave. */
function makeNoise(period: number, rand: () => number) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (u: number, v: number): number => {
    const x = ((u % period) + period) % period, y = ((v % period) + period) % period;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

const cache = new Map<number, SkinMaps>();

/**
 * Mapas procedurales de piel (color, rugosidad y normal) a `size`×`size` (2048 = "2K").
 * Poros y relieve salen de ruido fractal teselable más depresiones puntuales; no hay archivos ni licencias ajenas.
 */
export function makeSkinMaps(size = 2048): SkinMaps {
  const hit = cache.get(size);
  if (hit) return hit;
  const rand = mulberry(20260);
  const n1 = makeNoise(8, rand), n2 = makeNoise(32, rand), n3 = makeNoise(128, rand);
  const h = new Float32Array(size * size);
  const low = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const l = n1(u * 8, v * 8) * 0.6 + n2(u * 32, v * 32) * 0.4;
      const f = n3(u * 128, v * 128);
      low[y * size + x] = l;
      h[y * size + x] = l * 0.35 + f * 0.25;
    }
  }
  // Poros: depresiones gaussianas pequeñas repartidas al azar (con envoltura para que el mapa tesele).
  const pores = Math.round((size * size) / 700);
  for (let i = 0; i < pores; i++) {
    const cx = rand() * size, cy = rand() * size, r = 1.6 + rand() * 2.6, depth = 0.18 + rand() * 0.3, R = Math.ceil(r * 2.2);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d2 = dx * dx + dy * dy; if (d2 > R * R) continue;
      const px = (Math.floor(cx) + dx + size) % size, py = (Math.floor(cy) + dy + size) % size;
      h[py * size + px] -= depth * Math.exp(-d2 / (r * r));
    }
  }
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; const ctx = c.getContext('2d')!; return { c, ctx, img: ctx.createImageData(size, size) }; };
  const col = mk(), rou = mk(), nor = mk();
  const k = 5.0;
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1 + size) % size) * size, yp = ((y + 1) % size) * size, yy = y * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size, i = (yy + x) * 4;
      const dx = (h[yy + xp] - h[yy + xm]) * k, dy = (h[yp + x] - h[ym + x]) * k;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nor.img.data[i] = (-dx * inv * 0.5 + 0.5) * 255; nor.img.data[i + 1] = (-dy * inv * 0.5 + 0.5) * 255; nor.img.data[i + 2] = (inv * 0.5 + 0.5) * 255; nor.img.data[i + 3] = 255;
      const hv = h[yy + x], lv = low[yy + x];
      const shade = 0.97 + (lv - 0.5) * 0.08 + hv * 0.10;
      const red = (lv - 0.3) * 0.1; // solo variación rosada: con valores negativos la piel salía con motas verdosas
      col.img.data[i] = Math.min(255, (231 + red * 255) * shade); col.img.data[i + 1] = Math.min(255, (176 - red * 90) * shade); col.img.data[i + 2] = Math.min(255, (148 - red * 60) * shade); col.img.data[i + 3] = 255;
      const r = Math.max(0, Math.min(1, 0.58 + hv * 0.25 - 0.05)) * 255;
      rou.img.data[i] = r; rou.img.data[i + 1] = r; rou.img.data[i + 2] = r; rou.img.data[i + 3] = 255;
    }
  }
  col.ctx.putImageData(col.img, 0, 0); rou.ctx.putImageData(rou.img, 0, 0); nor.ctx.putImageData(nor.img, 0, 0);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
    return t;
  };
  const maps = { color: tex(col.c, true), rough: tex(rou.c, false), normal: tex(nor.c, false), size };
  cache.set(size, maps);
  return maps;
}
