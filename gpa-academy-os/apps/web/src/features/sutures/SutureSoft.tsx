import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EDGE, GAP0, WOUND_HALF, needlePath, type SPass, type SutureCaseDef, type Vec2 } from '@gpa/shared';
import { OVERLAY_Z, skinHeight } from '../scene/skinTextures';
import { SoftRenderer, vertexNormals, type SoftMesh, type TexData, type V3 } from '../guided/soft3d';
import { TENDON, makeFiberTexture, stumpGeometry } from './tendon';
import { tissueToView, viewToTissue } from './useSutureLab';

const DEPTH_VIS = 0.22;
const SIZE = 56, HALF = SIZE / 2;
const LAYERS = [
  { d0: 0, d1: 1.1, c: [208, 150, 129] as V3 },
  { d0: 1.1, d1: 4.3, c: [236, 208, 128] as V3 },
  { d0: 4.3, d1: 99, c: [134, 46, 54] as V3 },
];

let skinTex: TexData | null = null;
/** Textura de piel procedural (ruido de valor teselable). */
function skinTexture(): TexData {
  if (skinTex) return skinTex;
  const W = 128, data = new Uint8ClampedArray(W * W * 4);
  const h = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const v = 0.9 + 0.1 * (h(x, y) * 0.6 + h(Math.floor(x / 4), Math.floor(y / 4)) * 0.4);
    const i = (y * W + x) * 4; data[i] = 224 * v; data[i + 1] = 166 * v; data[i + 2] = 144 * v; data[i + 3] = 255;
  }
  return (skinTex = { w: W, h: W, data });
}
let fiberTex: TexData | null = null;
function fiberTexture(): TexData {
  if (fiberTex) return fiberTex;
  const c = makeFiberTexture().image as HTMLCanvasElement;
  return (fiberTex = { w: c.width, h: c.height, data: c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data });
}

/** Superficie de piel de un semibloque (coordenadas del tejido), desplazada `shift` en Y. */
function skinTop(x0: number, x1: number, y0: number, y1: number, shift: number): SoftMesh {
  const nx = Math.round((x1 - x0) / 1.5), ny = Math.max(2, Math.round((y1 - y0) / 1.5));
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), idx: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny, k = j * (nx + 1) + i;
    pos.set([x, y + shift, skinHeight(x, y)], k * 3); uv.set([x / 9, y / 9], k * 2);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  return { pos, idx, uv, tex: skinTexture(), nrm: vertexNormals(pos, idx), color: [255, 255, 255] };
}

/** Caras laterales del semibloque con las tres capas (piel, grasa y músculo) siguiendo el relieve. */
function slabSides(x0: number, x1: number, y0: number, y1: number, shift: number): SoftMesh[] {
  const edges: [number, number, number, number][] = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  return LAYERS.map((L) => {
    const pos: number[] = [], idx: number[] = [];
    for (const [ax, ay, bx, by] of edges) {
      const N = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 1.5)), base = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const t = i / N, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, hh = skinHeight(x, y);
        pos.push(x, y + shift, Math.max(hh - L.d0, -8), x, y + shift, Math.max(hh - L.d1, -8));
      }
      for (let i = 0; i < N; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const p = new Float32Array(pos);
    return { pos: p, idx, nrm: vertexNormals(p, idx), color: L.c, doubleSided: true, bias: 0.01 };
  });
}

const quad = (z: number, x0: number, x1: number, y0: number, y1: number, color: V3): SoftMesh => {
  const pos = new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), idx = [0, 1, 2, 0, 2, 3];
  return { pos, idx, nrm: vertexNormals(pos, idx), color, doubleSided: true };
};

/** Tubo (barrido de un círculo a lo largo de una polilínea). */
function tube(pts: V3[], r: number, color: V3, seg = 6): SoftMesh | null {
  if (pts.length < 2) return null;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // vector normal: producto con el eje Z (o X si es paralelo)
    let nx = -ty, ny = tx, nz = 0; if (Math.hypot(nx, ny) < 1e-3) { nx = 0; ny = -tz; nz = ty; }
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
    for (let s = 0; s < seg; s++) {
      const th = (s / seg) * Math.PI * 2, c = Math.cos(th) * r, sn = Math.sin(th) * r;
      pos.push(pts[i][0] + nx * c + bx * sn, pts[i][1] + ny * c + by * sn, pts[i][2] + nz * c + bz * sn);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < seg; s++) {
    const a = i * seg + s, b = i * seg + ((s + 1) % seg), c = a + seg, d = b + seg; idx.push(a, c, b, b, c, d);
  }
  const p = new Float32Array(pos);
  return { pos: p, idx, nrm: vertexNormals(p, idx), color, doubleSided: true, bias: 0.05 };
}

function sphere(c: V3, r: number, color: V3, unlit = false): SoftMesh {
  const LAT = 8, LON = 12, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= LAT; i++) for (let j = 0; j <= LON; j++) {
    const th = (i / LAT) * Math.PI, ph = (j / LON) * Math.PI * 2;
    pos.push(c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * Math.cos(th));
  }
  for (let i = 0; i < LAT; i++) for (let j = 0; j < LON; j++) { const a = i * (LON + 1) + j, b = a + 1, cc = a + LON + 1, d = cc + 1; idx.push(a, cc, b, b, cc, d); }
  const p = new Float32Array(pos);
  return { pos: p, idx, nrm: vertexNormals(p, idx), color, doubleSided: true, bias: 0.08, unlit };
}

export interface SutureSoftProps {
  def: SutureCaseDef; tissue?: 'piel' | 'tendon'; passes: SPass[]; pending: Vec2 | null; loops: number[]; approach: number;
  reference: SPass[] | null; showCompare: boolean; needleT: number | null;
  onPick?: (p: { x: number; y: number }) => void;
  onFail: (msg: string) => void;
}

/**
 * Vista 3D de la sutura por software (sin WebGL): bloque de piel con capas, herida, hilo, aguja y, en el Kessler, el tendón.
 * Clic: marca entrada/salida; arrastrar: orbitar; rueda: acercar.
 */
export function SutureSoft(p: SutureSoftProps) {
  const { def, passes, pending, loops, approach, reference, showCompare, needleT } = p;
  const tendon = (p.tissue ?? def.tissue) === 'tendon', circle = def.layout === 'circle';
  const top = tendon ? 1.0 : OVERLAY_Z + 0.9;
  const wrapRef = useRef<HTMLDivElement>(null), canvasRef = useRef<HTMLCanvasElement>(null), rend = useRef<SoftRenderer | null>(null);
  const props = useRef(p); props.current = p;
  const [size, setSize] = useState({ w: 640, h: 480 });
  const D0 = def.view.half * (tendon ? 3.6 : 3.3);
  const cam = useRef({ yaw: tendon ? 1.1 : 0, pitch: Math.atan2(0.82, 0.62), dist: D0 * 1.028 });
  const [, setVer] = useState(0);
  const bump = useCallback(() => setVer((v) => v + 1), []);

  useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) }); });
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const camera = () => {
    const { yaw, pitch, dist } = cam.current;
    return { pos: [dist * Math.cos(pitch) * Math.sin(yaw), -dist * Math.cos(pitch) * Math.cos(yaw), dist * Math.sin(pitch)] as V3, target: [0, 0, 0] as V3, up: [0, 0, 1] as V3, fovDeg: 34 };
  };

  const view = (q: Vec2, z: number): V3 => { const v = tissueToView(q, circle ? 0 : approach); return [v.x, v.y, z]; };
  const pathOf = (s: SPass): V3[] => needlePath(s).map((q) => { const v = tissueToView({ x: q.x, y: q.y }, approach); return [v.x, v.y, top + q.z * DEPTH_VIS] as V3; });

  const scale = Math.min(1, 900 / size.w);
  const cw = Math.round(size.w * scale), ch = Math.round(size.h * scale);

  // Mallas estáticas (bloque de piel, tendón) que dependen del acercamiento.
  const base = useMemo(() => {
    const meshes: SoftMesh[] = [];
    const e = EDGE - approach / 2;
    if (tendon) {
      meshes.push(quad(-9, -130, 130, -130, 130, [31, 100, 133]));
      for (const sign of [1, -1] as const) {
        const g = stumpGeometry(sign);
        const pos = new Float32Array(g.tube.getAttribute('position').array); for (let i = 1; i < pos.length; i += 3) pos[i] += -sign * approach / 2;
        const uv = new Float32Array(g.tube.getAttribute('uv').array); for (let i = 1; i < uv.length; i += 2) uv[i] *= TENDON.length / 5;
        meshes.push({ pos, idx: g.tube.getIndex()!.array as ArrayLike<number>, nrm: vertexNormals(pos, g.tube.getIndex()!.array as ArrayLike<number>), uv, tex: fiberTexture(), color: [246, 236, 217], doubleSided: true });
        const cp = new Float32Array(g.cap.getAttribute('position').array); for (let i = 1; i < cp.length; i += 3) cp[i] += -sign * approach / 2;
        meshes.push({ pos: cp, idx: g.cap.getIndex()!.array as ArrayLike<number>, nrm: vertexNormals(cp, g.cap.getIndex()!.array as ArrayLike<number>), color: [232, 210, 176], doubleSided: true });
      }
    } else if (circle) {
      meshes.push(skinTop(-HALF, HALF, -HALF, HALF, 0), ...slabSides(-HALF, HALF, -HALF, HALF, 0));
    } else {
      for (const side of [1, -1] as const) {
        const [y0, y1] = side > 0 ? [GAP0 / 2, HALF] : [-HALF, -GAP0 / 2], sh = -side * approach / 2;
        meshes.push(skinTop(-HALF, HALF, y0, y1, sh), ...slabSides(-HALF, HALF, y0, y1, sh));
      }
      if (e > 0) meshes.push(quad(-6.5, -HALF, HALF, -e, e, [74, 15, 26]));
    }
    return meshes;
  }, [approach, tendon, circle]);

  const draw = () => {
    const cv = canvasRef.current; if (!cv) return;
    try {
      if (!rend.current) rend.current = new SoftRenderer(cw, ch);
      const r = rend.current; r.resize(cw, ch);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const c = camera();
      r.setCamera({ pos: c.pos, target: c.target, up: c.up, fovDeg: c.fovDeg });
      r.clear([246, 249, 252], [207, 216, 229]);
      for (const m of base) r.draw(m);
      const solid: (SoftMesh | null)[] = [];
      passes.forEach((s, i) => {
        solid.push(tube(pathOf(s), 0.2, [21, 48, 106]));
        solid.push(sphere(view(s.entry, top), 0.8, [21, 48, 106]), sphere(view(s.exit, top), 0.8, [0, 194, 209]));
        void i;
      });
      if (pending) solid.push(sphere(view(pending, top), 0.9, [255, 255, 255], true));
      if (needleT !== null && passes.length) {
        const i = Math.max(0, Math.min(passes.length - 1, Math.floor(needleT)));
        const f = needleT >= passes.length ? 1 : Math.max(0, needleT - i), path = pathOf(passes[i]);
        const j = Math.min(path.length - 1, Math.round(f * (path.length - 1))), j0 = Math.max(0, j - 1), j1 = Math.min(path.length - 1, j0 + 1);
        const at = path[j], hd = Math.atan2(path[j1][1] - path[j0][1], path[j1][0] - path[j0][0]);
        const arc: V3[] = Array.from({ length: 14 }, (_, k) => { const s = -1.8 + (1.8 * k) / 13; return [at[0] + Math.cos(hd) * 2 * Math.sin(s), at[1] + Math.sin(hd) * 2 * Math.sin(s), at[2] + 2 * (1 - Math.cos(s))] as V3; });
        solid.push(tube(arc, 0.14, [233, 237, 245], 6));
      }
      for (const m of solid) if (m) r.draw(m);
      const ctx = cv.getContext('2d')!;
      ctx.putImageData(r.image, 0, 0);
      overlay(ctx, r);
    } catch (e) { props.current.onFail((e as Error).message || 'Error al dibujar la vista 3D por software'); }
  };

  const overlay = (ctx: CanvasRenderingContext2D, r: SoftRenderer) => {
    const px = (v: number) => v * scale;
    const line = (pts: V3[], color: string, width: number, dash?: [number, number]) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = px(width); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; if (dash) ctx.setLineDash([px(dash[0]), px(dash[1])]);
      ctx.beginPath(); let open = false;
      for (const q of pts) { const [x, y, z] = r.project(q); if (z >= r.depthAt(x, y) + 0.6) { open = false; continue; } if (!open) { ctx.moveTo(x, y); open = true; } else ctx.lineTo(x, y); }
      ctx.stroke(); ctx.restore();
    };
    const e = EDGE - approach / 2;
    if (!circle && !tendon) {
      line([[-WOUND_HALF, e, OVERLAY_Z + 0.2], [WOUND_HALF, e, OVERLAY_Z + 0.2]], '#8a3a3a', 2);
      line([[-WOUND_HALF, -e, OVERLAY_Z + 0.2], [WOUND_HALF, -e, OVERLAY_Z + 0.2]], '#8a3a3a', 2);
    }
    if (circle) line(Array.from({ length: 65 }, (_, i) => [Math.cos((i / 64) * Math.PI * 2) * 8, Math.sin((i / 64) * Math.PI * 2) * 8, OVERLAY_Z + 0.2] as V3), '#8a3a3a', 1.6, [4, 3]);
    if (showCompare && reference) for (const s of reference) line(needlePath(s).map((q) => { const v = tissueToView({ x: q.x, y: q.y }, approach); return [v.x, v.y, top + 0.2 + q.z * DEPTH_VIS] as V3; }), '#e6c56a', 2, [4, 3]);
    loops.forEach((i) => { const s = passes[i]; if (!s) return; const c = view(s.exit, top); line(Array.from({ length: 25 }, (_, k) => [c[0] + 1.5 * Math.cos((k / 24) * Math.PI * 2), c[1] + 1.5 * Math.sin((k / 24) * Math.PI * 2), c[2]] as V3), '#C9A227', 1.6); });
  };

  const raf = useRef(0);
  useEffect(() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf.current); /* eslint-disable-next-line react-hooks/exhaustive-deps */ });

  // Clic = marcar; arrastrar = orbitar; rueda = acercar.
  useEffect(() => {
    const cv = canvasRef.current; if (!cv) return;
    const pickAt = (cx: number, cy: number): Vec2 | null => {
      const r = rend.current; if (!r) return null;
      const rc = cv.getBoundingClientRect();
      const { o, d } = r.ray(((cx - rc.left) / rc.width) * cv.width, ((cy - rc.top) / rc.height) * cv.height);
      let z = tendon ? 0.55 : 0, x = 0, y = 0;
      for (let k = 0; k < 4; k++) { if (Math.abs(d[2]) < 1e-6) return null; const t = (z - o[2]) / d[2]; if (t <= 0) return null; x = o[0] + d[0] * t; y = o[1] + d[1] * t; if (!tendon) z = skinHeight(x, y); }
      if (Math.abs(x) > HALF + 8 || Math.abs(y) > HALF + 8) return null;
      return viewToTissue({ x, y }, circle ? 0 : props.current.approach);
    };
    let down: { id: number; x: number; y: number; moved: boolean } | null = null;
    const pd = (e: PointerEvent) => { if (e.button !== 0) return; down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch { /* sin captura */ } };
    const pm = (e: PointerEvent) => {
      if (!down || down.id !== e.pointerId) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 5) return;
      down.moved = true;
      const c = cam.current; c.yaw -= dx * 0.006; c.pitch = Math.max(0.2, Math.min(1.45, c.pitch + dy * 0.006));
      down.x = e.clientX; down.y = e.clientY; bump();
    };
    const pu = (e: PointerEvent) => {
      if (!down || down.id !== e.pointerId) return;
      const was = down; down = null;
      if (!was.moved && props.current.onPick) { const q = pickAt(e.clientX, e.clientY); if (q) props.current.onPick(q); }
    };
    const wh = (e: WheelEvent) => { e.preventDefault(); const c = cam.current; c.dist = Math.max(D0 * 0.45, Math.min(D0 * 2.2, c.dist * (1 + Math.sign(e.deltaY) * 0.08))); bump(); };
    cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm); cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu); cv.addEventListener('wheel', wh, { passive: false });
    return () => { cv.removeEventListener('pointerdown', pd); cv.removeEventListener('pointermove', pm); cv.removeEventListener('pointerup', pu); cv.removeEventListener('pointercancel', pu); cv.removeEventListener('wheel', wh); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tendon, circle, D0]);

  // Acceso para pruebas: punto del tejido → píxeles de pantalla.
  useEffect(() => {
    const cv = canvasRef.current as (HTMLCanvasElement & { __sutura?: unknown }) | null; if (!cv) return;
    cv.__sutura = { proyectar: (q: Vec2): [number, number] => { const r = rend.current!; const v = view(q, tendon ? 0.55 : skinHeight(q.x, q.y)); const [x, y] = r.project(v); const rc = cv.getBoundingClientRect(); return [rc.left + (x / cv.width) * rc.width, rc.top + (y / cv.height) * rc.height]; } };
    return () => { delete cv.__sutura; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approach, tendon, circle]);

  return (
    <div ref={wrapRef} className="absolute inset-0" data-testid="visor-soft-sutura">
      <canvas ref={canvasRef} width={cw} height={ch} data-testid="visor-3d" style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: p.onPick ? 'crosshair' : 'grab' }} />
    </div>
  );
}
void GAP0;
