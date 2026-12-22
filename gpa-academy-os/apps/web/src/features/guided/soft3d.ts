/**
 * Rasterizador 3D por software (CPU) para cuando el navegador no tiene WebGL: dibuja mallas con textura,
 * iluminación por vértice, z-buffer y transparencia sobre un ImageData. Es lo bastante rápido para una
 * malla de ~18 mil triángulos a ~700×500 px y se dibuja solo cuando algo cambia.
 */
export type V3 = [number, number, number];

export interface TexData { w: number; h: number; data: Uint8ClampedArray }

export interface SoftMesh {
  pos: Float32Array;
  idx: ArrayLike<number>;
  nrm?: Float32Array;
  uv?: Float32Array;
  tex?: TexData;
  /** Color plano (0–255) si no hay textura; se multiplica por la textura si hay ambas. */
  color?: V3;
  alpha?: number;
  /** Desplazamiento hacia la cámara (unidades de la escena) para que las láminas ganen al fondo sin parpadeo. */
  bias?: number;
  doubleSided?: boolean;
  /** Sin iluminación (relleno plano). */
  unlit?: boolean;
}

export interface SoftCamera { pos: V3; target: V3; up: V3; fovDeg: number }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Normales de vértice (promedio ponderado por área) de una malla indexada. */
export function vertexNormals(pos: Float32Array, idx: ArrayLike<number>): Float32Array {
  const n = new Float32Array(pos.length);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[i] += nx; n[i + 1] += ny; n[i + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

export class SoftRenderer {
  w: number; h: number;
  image: ImageData;
  depth: Float32Array;
  private focal = 1;
  private cam!: { pos: V3; r: V3; u: V3; f: V3 };
  private light1: V3 = [0, 0, 1];
  private light2: V3 = [0, 0, 1];

  constructor(w: number, h: number) {
    this.w = w; this.h = h;
    this.image = new ImageData(w, h);
    this.depth = new Float32Array(w * h);
  }

  resize(w: number, h: number) { if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.image = new ImageData(w, h); this.depth = new Float32Array(w * h); } }

  setCamera(c: SoftCamera) {
    const f = norm(sub(c.target, c.pos)), r = norm(cross(f, c.up)), u = cross(r, f);
    this.cam = { pos: c.pos, r, u, f };
    this.focal = (this.h / 2) / Math.tan((c.fovDeg * Math.PI) / 360);
    // Luz principal arriba-izquierda-delante de la cámara; relleno suave desde la izquierda.
    this.light1 = norm([-r[0] * 0.35 + u[0] * 0.6 - f[0] * 0.8, -r[1] * 0.35 + u[1] * 0.6 - f[1] * 0.8, -r[2] * 0.35 + u[2] * 0.6 - f[2] * 0.8]);
    this.light2 = norm([-r[0] * 0.9 - f[0] * 0.4, -r[1] * 0.9 - f[1] * 0.4, -r[2] * 0.9 - f[2] * 0.4]);
  }

  /** Proyecta un punto del mundo: [x, y] en píxeles y profundidad (distancia a lo largo del eje de la cámara). */
  project(p: V3): [number, number, number] {
    const d = sub(p, this.cam.pos);
    const z = dot(d, this.cam.f);
    return [this.w / 2 + (dot(d, this.cam.r) / z) * this.focal, this.h / 2 - (dot(d, this.cam.u) / z) * this.focal, z];
  }

  /** Rayo (origen y dirección) que pasa por el píxel (px, py). */
  ray(px: number, py: number): { o: V3; d: V3 } {
    const { r, u, f, pos } = this.cam;
    const x = (px - this.w / 2) / this.focal, y = -(py - this.h / 2) / this.focal;
    return { o: pos, d: norm([f[0] + r[0] * x + u[0] * y, f[1] + r[1] * x + u[1] * y, f[2] + r[2] * x + u[2] * y]) };
  }

  /** Fondo: color plano o degradado vertical entre `bg` y `bottom`. */
  clear(bg: V3, bottom: V3 = bg) {
    const d = this.image.data, { w, h } = this;
    for (let y = 0; y < h; y++) {
      const t = h > 1 ? y / (h - 1) : 0, r = bg[0] + (bottom[0] - bg[0]) * t, g = bg[1] + (bottom[1] - bg[1]) * t, b = bg[2] + (bottom[2] - bg[2]) * t;
      for (let i = y * w * 4, e = i + w * 4; i < e; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; }
    }
    this.depth.fill(1e9);
  }

  /** Profundidad en el píxel más cercano (1e9 si no hay nada). */
  depthAt(x: number, y: number): number {
    const xi = Math.round(x), yi = Math.round(y);
    return xi < 0 || yi < 0 || xi >= this.w || yi >= this.h ? 1e9 : this.depth[yi * this.w + xi];
  }

  draw(m: SoftMesh) {
    const { w, h, focal } = this;
    const { pos, idx } = m;
    const nv = pos.length / 3;
    const sx = new Float32Array(nv), sy = new Float32Array(nv), sz = new Float32Array(nv), inten = new Float32Array(nv);
    const cp = this.cam.pos, cr = this.cam.r, cu = this.cam.u, cf = this.cam.f;
    const l1 = this.light1, l2 = this.light2;
    const bias = m.bias ?? 0;
    for (let i = 0; i < nv; i++) {
      const dx = pos[i * 3] - cp[0], dy = pos[i * 3 + 1] - cp[1], dz = pos[i * 3 + 2] - cp[2];
      const z = dx * cf[0] + dy * cf[1] + dz * cf[2];
      sz[i] = z;
      if (z < 0.05) { sx[i] = NaN; continue; }
      sx[i] = w / 2 + ((dx * cr[0] + dy * cr[1] + dz * cr[2]) / z) * focal;
      sy[i] = h / 2 - ((dx * cu[0] + dy * cu[1] + dz * cu[2]) / z) * focal;
      if (m.unlit || !m.nrm) inten[i] = 1;
      else {
        const nx = m.nrm[i * 3], ny = m.nrm[i * 3 + 1], nz = m.nrm[i * 3 + 2];
        // Cara hacia la cámara en ambos sentidos para láminas de doble cara.
        let s = 1;
        if (m.doubleSided && nx * dx + ny * dy + nz * dz > 0) s = -1;
        const d1 = Math.max(0, s * (nx * l1[0] + ny * l1[1] + nz * l1[2])), d2 = Math.max(0, s * (nx * l2[0] + ny * l2[1] + nz * l2[2]));
        inten[i] = Math.min(1.08, 0.44 + 0.56 * d1 + 0.12 * d2); // sin quemar la piel clara
      }
    }
    const out = this.image.data, zb = this.depth;
    const tex = m.tex, uv = m.uv;
    const col = m.color ?? [255, 255, 255];
    const alpha = m.alpha ?? 1;
    const writeDepth = alpha >= 1;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      const ax = sx[a], ay = sy[a], bx = sx[b], by = sy[b], cx = sx[c], cy = sy[c];
      if (ax !== ax || bx !== bx || cx !== cx) continue; // detrás de la cámara
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area === 0) continue;
      if (area > 0 && !m.doubleSided) continue; // cara trasera (en pantalla, antihorario = hacia la cámara con Y invertida)
      const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
      const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
      if (minX > maxX || minY > maxY) continue;
      const iz0 = 1 / sz[a], iz1 = 1 / sz[b], iz2 = 1 / sz[c];
      const inv = 1 / area;
      let u0 = 0, v0 = 0, u1 = 0, v1 = 0, u2 = 0, v2 = 0;
      if (tex && uv) { u0 = uv[a * 2] * iz0; v0 = uv[a * 2 + 1] * iz0; u1 = uv[b * 2] * iz1; v1 = uv[b * 2 + 1] * iz1; u2 = uv[c * 2] * iz2; v2 = uv[c * 2 + 1] * iz2; }
      const i0 = inten[a], i1 = inten[b], i2 = inten[c];
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inv;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inv;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const iz = w0 * iz0 + w1 * iz1 + w2 * iz2;
          const z = 1 / iz - bias;
          const k = y * w + x;
          if (z >= zb[k]) continue;
          let r = col[0], g = col[1], bl = col[2];
          if (tex && uv) {
            let u = (w0 * u0 + w1 * u1 + w2 * u2) / iz, v = (w0 * v0 + w1 * v1 + w2 * v2) / iz;
            u -= Math.floor(u); v -= Math.floor(v);
            // Muestreo bilineal (suaviza la textura de 1024 px al acercarse).
            const fx = u * tex.w - 0.5, fy = (1 - v) * tex.h - 0.5;
            const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
            const xa = x0 < 0 ? 0 : x0 >= tex.w ? tex.w - 1 : x0, xb = x0 + 1 >= tex.w ? tex.w - 1 : x0 + 1 < 0 ? 0 : x0 + 1;
            const ya = y0 < 0 ? 0 : y0 >= tex.h ? tex.h - 1 : y0, yb = y0 + 1 >= tex.h ? tex.h - 1 : y0 + 1 < 0 ? 0 : y0 + 1;
            const t00 = (ya * tex.w + xa) * 4, t10 = (ya * tex.w + xb) * 4, t01 = (yb * tex.w + xa) * 4, t11 = (yb * tex.w + xb) * 4;
            const d = tex.data, w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
            r = ((d[t00] * w00 + d[t10] * w10 + d[t01] * w01 + d[t11] * w11) * col[0]) / 255;
            g = ((d[t00 + 1] * w00 + d[t10 + 1] * w10 + d[t01 + 1] * w01 + d[t11 + 1] * w11) * col[1]) / 255;
            bl = ((d[t00 + 2] * w00 + d[t10 + 2] * w10 + d[t01 + 2] * w01 + d[t11 + 2] * w11) * col[2]) / 255;
          }
          const li = w0 * i0 + w1 * i1 + w2 * i2;
          r *= li; g *= li; bl *= li;
          const o = k * 4;
          if (alpha < 1) { out[o] = out[o] * (1 - alpha) + r * alpha; out[o + 1] = out[o + 1] * (1 - alpha) + g * alpha; out[o + 2] = out[o + 2] * (1 - alpha) + bl * alpha; }
          else { out[o] = r; out[o + 1] = g; out[o + 2] = bl; }
          if (writeDepth) zb[k] = z;
        }
      }
    }
  }
}
