import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { applyTransform, bedPolys, closingHull, deg, dist, fromWorld, polyLength, polyUpTo, sampleSurface, toWorld, type Transform, type Vec2 } from '@gpa/shared';
import type { HeadData } from './head';
import { centroidOf, Chip, drape, EPS, grow, LIFT_H, makeGround, anchorOf, smooth, THK, type Ground, type GuidedSceneProps, type GuidedView } from './GuidedScene';
import { tessellate, type Tess } from './tissue';
import { SoftRenderer, vertexNormals, type SoftMesh, type TexData, type V3 } from './soft3d';
import { attachGestures, demoInstrument } from './gestures';

const GOLD = '#c9a227';
const OBL = (-40 * Math.PI) / 180;

const skinCache = new WeakMap<HeadData, TexData>();
/** Píxeles de la textura de piel (la vista por software muestrea la imagen directamente). */
function skinPixels(head: HeadData): TexData {
  let t = skinCache.get(head);
  if (!t) {
    const img = head.map.image as HTMLImageElement;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0);
    t = { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data };
    skinCache.set(head, t);
  }
  return t;
}

const tessCache = new WeakMap<Vec2[], Tess>();
const tessOf = (poly: Vec2[]) => { let t = tessCache.get(poly); if (!t) { t = tessellate(poly); tessCache.set(poly, t); } return t; };
const hex = (c: string): V3 => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

interface Patch3 { top: SoftMesh; skirt: SoftMesh | null; rim: V3[] }

/** Lámina de tejido sobre la superficie (misma geometría que la vista WebGL). */
function patch(g: Ground, head: HeadData, tex: TexData, poly: Vec2[], t: Transform | undefined, k: number, lift: number, kind: 'skin' | 'bed' | 'ghost', color: V3, alpha = 1): Patch3 {
  const tess = tessOf(poly);
  const a = t ? anchorOf(poly, t) : { x: 0, y: 0 };
  const maxD = Math.max(1e-6, ...poly.map((p) => dist(p, a)));
  const up = LIFT_H * lift * (1 - smooth(0.85, 1, k));
  const base = kind === 'skin' ? EPS : kind === 'bed' ? 0.0025 : 0.004;
  const pos = new Float32Array(tess.pts.length * 3), uv = new Float32Array(tess.pts.length * 2);
  tess.pts.forEach((q, i) => {
    const d = t ? applyTransform(q, t, k) : q;
    const w = t ? smooth(0, 1, dist(q, a) / maxD) : 0;
    const v = g.at(d, base + up * w);
    pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    const [u, vv] = g.uvAt(q); uv[i * 2] = u; uv[i * 2 + 1] = vv;
  });
  const top: SoftMesh = { pos, idx: tess.tris, uv, nrm: vertexNormals(pos, tess.tris), bias: kind === 'ghost' ? 0.03 : 0.02, doubleSided: true, color, alpha, unlit: kind === 'ghost' };
  if (kind === 'skin') { top.tex = tex; top.color = [255, 241, 234]; }
  const rim: V3[] = [];
  let skirt: SoftMesh | null = null;
  if (kind === 'skin') {
    const n = tess.boundary.length, sp = new Float32Array(n * 6), idx: number[] = [];
    tess.boundary.forEach((bi, i) => {
      const d = t ? applyTransform(tess.pts[bi], t, k) : tess.pts[bi];
      const w = t ? smooth(0, 1, dist(tess.pts[bi], a) / maxD) : 0;
      const tp = g.at(d, base + up * w), bt = g.at(d, base + up * w - THK);
      sp.set([tp.x, tp.y, tp.z, bt.x, bt.y, bt.z], i * 6);
      rim.push([tp.x, tp.y, tp.z]);
    });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i * 2, i * 2 + 1, j * 2, i * 2 + 1, j * 2 + 1, j * 2); }
    skirt = { pos: sp, idx, nrm: vertexNormals(sp, idx), color: [217, 141, 125], bias: 0.02, doubleSided: true };
    rim.push(rim[0]);
  }
  void head;
  return { top, skirt, rim };
}

/**
 * Vista 3D por software (sin WebGL): la misma escena que la vista WebGL dibujada con un rasterizador en CPU.
 * Mantiene los gestos, la cámara (vista de trabajo, oblicua y órbita en «Explorar») y las etiquetas.
 */
export function GuidedSoft(p: GuidedSceneProps & { onFail: (msg: string) => void }) {
  const { head, def, design, kind, tool } = p;
  const g = useMemo(() => makeGround(head, def), [head, def.view]); // eslint-disable-line react-hooks/exhaustive-deps
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rend = useRef<SoftRenderer | null>(null);
  const props = useRef(p); props.current = p;
  const [size, setSize] = useState({ w: 640, h: 480 });
  const cam = useRef({ yaw: 0, pitch: 0, dist: 3.2 });
  const camTarget = useRef<{ yaw: number; pitch: number; dist: number } | null>(null);
  const [ver, setVer] = useState(0);
  const bump = useCallback(() => setVer((v) => v + 1), []);
  const [instr, setInstr] = useState<{ at: Vec2; grip: boolean } | null>(null);

  const { frame } = head;
  const O = frame.o as V3, N = frame.n as V3, E1 = frame.e1 as V3, E2 = frame.e2 as V3;
  const camera = () => {
    const { yaw, pitch, dist: d } = cam.current;
    const pos: V3 = [0, 0, 0];
    for (let i = 0; i < 3; i++) pos[i] = O[i] + d * (N[i] * Math.cos(yaw) * Math.cos(pitch) + E1[i] * Math.sin(yaw) * Math.cos(pitch) + E2[i] * Math.sin(pitch));
    return { pos, target: O, up: E2, fovDeg: 30 };
  };

  // Tamaño del visor.
  useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) }); });
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // Vistas predefinidas con transición suave.
  useEffect(() => {
    camTarget.current = p.view === 'work' ? { yaw: 0, pitch: 0, dist: 3.2 } : { yaw: OBL, pitch: 0.06, dist: 3.2 };
    let raf = 0;
    const step = () => {
      const t = camTarget.current; if (!t) return;
      const c = cam.current;
      c.yaw += (t.yaw - c.yaw) * 0.22; c.pitch += (t.pitch - c.pitch) * 0.22; c.dist += (t.dist - c.dist) * 0.22;
      bump();
      if (Math.abs(t.yaw - c.yaw) + Math.abs(t.pitch - c.pitch) + Math.abs(t.dist - c.dist) < 0.004) { Object.assign(c, t); camTarget.current = null; bump(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [p.view, p.viewNonce, bump]);

  // Superficie: punto del plano de la figura bajo un píxel (se avanza por el rayo hasta cruzar el mapa de alturas).
  const pick = (px: number, py: number): Vec2 | null => {
    const r = rend.current; if (!r) return null;
    const { o, d } = r.ray(px, py);
    const of = fromWorld(frame, o), df: V3 = [d[0] * E1[0] + d[1] * E1[1] + d[2] * E1[2], d[0] * E2[0] + d[1] * E2[1] + d[2] * E2[2], d[0] * N[0] + d[1] * N[1] + d[2] * N[2]];
    const half = head.field.half;
    const at = (t: number) => { const x = of[0] + df[0] * t, y = of[1] + df[1] * t, z = of[2] + df[2] * t; return { x, y, z, h: sampleSurface(head.field, x, y).z, inside: Math.abs(x) < half && Math.abs(y) < half }; };
    const D = cam.current.dist;
    let prev = D - 1.3;
    for (let t = prev; t <= D + 1.3; t += 0.012) {
      const a = at(t);
      if (a.inside && a.z <= a.h) {
        let lo = prev, hi = t;
        for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; const q = at(m); if (q.inside && q.z <= q.h) hi = m; else lo = m; }
        const q = at(hi);
        const w = toWorld(frame, q.x, q.y, q.h);
        return g.planOf(new THREE.Vector3(w[0], w[1], w[2]));
      }
      prev = t;
    }
    return null;
  };

  // Gestos y órbita.
  useEffect(() => {
    const cv = canvasRef.current; if (!cv) return;
    const toPix = (ev: PointerEvent) => { const rc = cv.getBoundingClientRect(); return [((ev.clientX - rc.left) / rc.width) * cv.width, ((ev.clientY - rc.top) / rc.height) * cv.height] as const; };
    const undo = attachGestures<null>(cv, (ev) => { const [x, y] = toPix(ev); const pl = pick(x, y); return pl ? { plan: pl, extra: null } : null; }, props, (pt, grip) => setInstr(pt ? { at: pt.plan, grip } : null));
    let orbit: { id: number; x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { if (props.current.tool !== 'explore' || e.button !== 0) return; orbit = { id: e.pointerId, x: e.clientX, y: e.clientY }; camTarget.current = null; try { cv.setPointerCapture(e.pointerId); } catch { /* sin captura */ } };
    const move = (e: PointerEvent) => {
      if (!orbit || orbit.id !== e.pointerId) return;
      const c = cam.current;
      c.yaw = Math.max(-1.3, Math.min(1.3, c.yaw - (e.clientX - orbit.x) * 0.006));
      c.pitch = Math.max(-0.7, Math.min(0.7, c.pitch + (e.clientY - orbit.y) * 0.006));
      orbit.x = e.clientX; orbit.y = e.clientY; bump();
    };
    const up = (e: PointerEvent) => { if (orbit?.id === e.pointerId) orbit = null; };
    const wheel = (e: WheelEvent) => { if (props.current.tool !== 'explore') return; e.preventDefault(); cam.current.dist = Math.max(1.6, Math.min(5, cam.current.dist * (1 + Math.sign(e.deltaY) * 0.08))); camTarget.current = null; bump(); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wheel, { passive: false });
    return () => { undo(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);

  // Acceso para pruebas y vídeo (como en las otras vistas).
  useEffect(() => {
    const cv = canvasRef.current as (HTMLCanvasElement & { __guiado?: unknown }) | null; if (!cv) return;
    cv.__guiado = {
      proyectar: (pt: Vec2, dz = 0.01): [number, number] => { const r = rend.current!; const w = g.at(pt, dz); const [x, y] = r.project([w.x, w.y, w.z]); const rc = cv.getBoundingClientRect(); return [rc.left + (x / cv.width) * rc.width, rc.top + (y / cv.height) * rc.height]; },
      trazo: design.incisions.flat(),
      piezas: design.pieces.map((pc) => ({ poly: pc.poly, transform: pc.transform })),
      cierre: props.current.donor ?? null,
    };
    return () => { delete cv.__guiado; };
  }, [g, design]);

  // Dibujo (se reagrupa en un solo fotograma por cambio).
  const skin = useMemo(() => skinPixels(head), [head]);
  const headMesh = useMemo<SoftMesh>(() => ({
    pos: head.geometry.getAttribute('position').array as Float32Array, nrm: head.geometry.getAttribute('normal').array as Float32Array,
    uv: head.geometry.getAttribute('uv').array as Float32Array, idx: head.geometry.getIndex()!.array as ArrayLike<number>, tex: skin, color: [255, 255, 255],
  }), [head, skin]);

  const showFinalSet = kind === 'suturar';
  const closeT = p.donor ? (showFinalSet ? 1 : p.k >= 0.999 ? (p.closure ?? 0) : 0) : 0;
  const k = showFinalSet ? 1 : p.k;
  const lift = showFinalSet ? 0 : p.lift;
  const showPlan = p.planStage !== null;
  const stage = p.planStage ?? 2;
  const outlinesVisible = p.guides && (showPlan ? stage >= 2 : kind === 'incision' || (kind === 'levantar' && lift < 0.02));
  const pieces = design.pieces;
  const t0 = pieces[0]?.transform;
  const incisionPaths = design.incisions;
  const totalLen = useMemo(() => incisionPaths.reduce((a, l) => a + polyLength(l), 0), [incisionPaths]);
  const traced = useMemo(() => { const out: Vec2[][] = []; let rest = p.trace; for (const l of incisionPaths) { const L = polyLength(l); if (rest <= 0) break; out.push(rest >= L ? l : polyUpTo(l, rest)); rest -= L; } return out; }, [incisionPaths, p.trace]);
  const showIncisionDone = kind !== 'caso' && kind !== 'plan' && kind !== 'incision';
  const centroid = useMemo(() => { const q = pieces[0]?.poly ?? []; return q.reduce((a, c) => ({ x: a.x + c.x / q.length, y: a.y + c.y / q.length }), { x: 0, y: 0 }); }, [pieces]);
  const tip = useMemo(() => {
    let rest = p.trace;
    for (const l of incisionPaths) { const L = polyLength(l); if (rest <= L) { const u = polyUpTo(l, rest); return u[u.length - 1]; } rest -= L; }
    const last = incisionPaths[incisionPaths.length - 1]; return last[last.length - 1];
  }, [incisionPaths, p.trace]);
  const demoI = p.demo ? demoInstrument(design, kind, p.trace, p.k, p.stitches, p.targets, p.donor?.center) : null;
  const inst = p.demo ? (demoI && demoI.tool !== 'suture' ? { at: demoI.at, grip: demoI.grip } : null) : instr;

  const scale = Math.min(1, 900 / size.w);
  const cw = Math.round(size.w * scale), ch = Math.round(size.h * scale);

  const draw = () => {
    const cv = canvasRef.current; if (!cv) return;
    try {
      if (!rend.current) rend.current = new SoftRenderer(cw, ch);
      const r = rend.current; r.resize(cw, ch);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      r.setCamera(camera());
      r.clear([251, 252, 254], [207, 216, 229]);
      r.draw(headMesh);
      const beds: Patch3[] = [];
      if (def.defect.length > 2) beds.push(patch(g, head, skin, def.defect, undefined, 0, 0, 'bed', [116, 18, 31]));
      for (const s of def.fixed) if (s.kind === 'circle') beds.push(patch(g, head, skin, Array.from({ length: 40 }, (_, i) => ({ x: s.pts[0].x + Math.cos((i / 40) * Math.PI * 2) * (s.r ?? 1), y: s.pts[0].y + Math.sin((i / 40) * Math.PI * 2) * (s.r ?? 1) })), undefined, 0, 0, 'bed', [116, 18, 31]));
      if ((k > 0 || lift > 0.001) && closeT <= 0) for (const poly of bedPolys(design, k)) beds.push(patch(g, head, skin, poly, undefined, 0, 0, 'bed', [116, 18, 31]));
      if (closeT > 0 && closeT < 0.999 && p.donor) beds.push(patch(g, head, skin, closingHull(p.donor, closeT), undefined, 0, 0, 'bed', [116, 18, 31]));
      for (const b of beds) r.draw(b.top);
      if (lift > 0.02 && k < 0.9) for (const pc of pieces) r.draw(patch(g, head, skin, growMemo(pc.poly), pc.transform, k, 0, 'ghost', [26, 11, 11], 0.26 * lift * (1 - smooth(0.6, 0.9, k))).top);
      const flaps: Patch3[] = [];
      if (!(showPlan && stage < 2)) for (const pc of pieces) flaps.push(patch(g, head, skin, pc.poly, pc.transform, k, lift, 'skin', [255, 255, 255]));
      for (const f of flaps) { r.draw(f.top); if (f.skirt) r.draw(f.skirt); }
      if (outlinesVisible) for (const pc of pieces) r.draw(patch(g, head, skin, pc.poly, undefined, 0, 0, 'ghost', pc.tint ? hex(pc.tint) : [0, 194, 209], pc.tint ? 0.36 : 0.34).top);

      const ctx = cv.getContext('2d')!;
      ctx.putImageData(r.image, 0, 0);
      overlay(ctx, r, flaps);
    } catch (e) { props.current.onFail((e as Error).message || 'Error al dibujar la vista 3D por software'); }
  };

  // Elementos 2D encima de la imagen (líneas apoyadas en la piel, marcas, instrumento), con prueba de oclusión.
  const overlay = (ctx: CanvasRenderingContext2D, r: SoftRenderer, flaps: Patch3[]) => {
    const px = (v: number) => v * scale;
    const vis = (w: THREE.Vector3) => { const [x, y, z] = r.project([w.x, w.y, w.z]); return { x, y, z, ok: z < r.depthAt(x, y) + 0.04 }; };
    const line = (pts: THREE.Vector3[] | V3[], color: string, width: number, dash?: [number, number], alpha = 1) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = px(width); ctx.globalAlpha = alpha; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; if (dash) ctx.setLineDash([px(dash[0]), px(dash[1])]);
      let open = false; ctx.beginPath();
      for (const q of pts) {
        const w = Array.isArray(q) ? new THREE.Vector3(q[0], q[1], q[2]) : q;
        const v = vis(w);
        if (!v.ok) { open = false; continue; }
        if (!open) { ctx.moveTo(v.x, v.y); open = true; } else ctx.lineTo(v.x, v.y);
      }
      ctx.stroke(); ctx.restore();
    };
    const dot = (w: THREE.Vector3, rad: number, fill: string, ring?: string) => { const v = vis(w); if (!v.ok) return; ctx.beginPath(); ctx.arc(v.x, v.y, px(rad), 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (ring) { ctx.lineWidth = px(1.6); ctx.strokeStyle = ring; ctx.stroke(); } };
    if (p.guides || showPlan) for (const s of def.fixed) {
      if (s.kind === 'line') { if (!(design.skin && k > 0.001)) line(drape(g, s.pts, 0.012), '#51606b', 1.4, [6, 5]); }
      else if (s.kind === 'point' && s.role === 'pivot') dot(g.at(s.pts[0], 0.016), 4.5, GOLD, '#fff');
      else if (s.kind === 'poly') line(drape(g, [...s.pts, s.pts[0]], 0.012), '#d94a5e', 1.6, [6, 5]);
    }
    if (outlinesVisible) for (const pc of pieces) line(drape(g, [...pc.poly, pc.poly[0]], 0.014), pc.tint ?? '#007c89', 2, [5, 4]);
    const chip = (w: THREE.Vector3, text: string, bg: string, fg: string, ring?: string, round = false) => {
      const v = vis(w); if (!v.ok) return;
      ctx.save(); ctx.font = `700 ${px(13)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = round ? px(26) : ctx.measureText(text).width + px(16), th = round ? px(26) : px(20);
      ctx.beginPath(); ctx.roundRect(v.x - tw / 2, v.y - th / 2, tw, th, round ? th / 2 : px(5)); ctx.fillStyle = bg; ctx.fill();
      if (ring) { ctx.lineWidth = px(2); ctx.strokeStyle = ring; ctx.stroke(); }
      ctx.fillStyle = fg; ctx.fillText(text, v.x, v.y + px(0.5)); ctx.restore();
    };
    if ((showPlan && stage === 1) && p.guides) for (const a of design.arcs ?? []) { line(drape(g, a.pts, 0.02, 0.6), '#00a3b1', 2.2); chip(g.at(a.at, 0.05), a.label, '#0b1e3d', '#fff'); }
    if (p.guides && !(showPlan && stage < 2) && kind !== 'suturar') for (const pc of pieces) if (pc.tag) chip(g.at(applyTransform(centroidOf(pc.poly), pc.transform, k), 0.05 + 0.11 * lift * (1 - smooth(0.85, 1, k))), pc.tag, '#071426', pc.tint ?? '#fff', pc.tint ?? '#fff', true);
    const moved = !!design.skin && k > 0.001; // en la Z-plastia las incisiones pasan a ser los bordes de los colgajos y del lecho
    if (p.guides && (showPlan && stage >= (design.arcs ? 1 : 2) || kind === 'incision') && !moved) for (const l of incisionPaths) { line(drape(g, l, 0.015), '#ffffff', 4.6, undefined, 0.65); line(drape(g, l, 0.016), '#0b1e3d', 2, [7, 5]); }
    if (!moved) for (const l of showIncisionDone ? incisionPaths : traced) { line(drape(g, l, 0.012), '#ffffff', 6.4, undefined, 0.62); line(drape(g, l, 0.014), '#6d0a18', 3.2); }
    for (const f of flaps) if (f.rim.length) line(f.rim, '#7a2630', 1.6, undefined, 0.9);
    if (closeT >= 0.999 && p.donor) { const ln = drape(g, [p.donor.a, p.donor.b], 0.012, 0.6); line(ln, '#ffffff', 6.4, undefined, 0.62); line(ln, '#6d0a18', 3.2); }
    if (showPlan && stage >= 1) for (const m of p.marks) dot(g.at(m, 0.014), 6, '#0b1e3d', '#fff');
    if (kind === 'incision' && p.trace < totalLen) dot(g.at(tip, 0.02), 4, '#fff', '#0b1e3d');
    if ((kind === 'levantar' || kind === 'transponer') && t0) {
      if (t0.kind === 'rotate') {
        let far = pieces[0].poly[0], rr = 0;
        for (const q of pieces[0].poly) { const d = dist(q, t0.pivot); if (d > rr) { rr = d; far = q; } }
        const a0 = Math.atan2(far.y - t0.pivot.y, far.x - t0.pivot.x);
        const arc = (f: number) => Array.from({ length: 41 }, (_, i) => ({ x: t0.pivot.x + Math.cos(a0 + t0.angle * f * (i / 40)) * rr, y: t0.pivot.y + Math.sin(a0 + t0.angle * f * (i / 40)) * rr }));
        line(drape(g, arc(1), 0.03, 1.2), GOLD, 1.6, [6, 5], 0.85);
        if (p.k > 0.01) line(drape(g, arc(Math.max(p.k, 0.001)), 0.032, 1.2), GOLD, 3.4);
        dot(g.at(t0.pivot, 0.03), 5, 'rgba(0,0,0,0)', GOLD);
      } else {
        const end = { x: centroid.x + t0.vec.x, y: centroid.y + t0.vec.y };
        line(drape(g, [centroid, end], 0.03, 1.2), GOLD, 1.8, [6, 5], 0.85);
        if (p.k > 0.01) line(drape(g, [centroid, { x: centroid.x + t0.vec.x * p.k, y: centroid.y + t0.vec.y * p.k }], 0.032, 1.2), GOLD, 3.4);
      }
    }
    if (kind === 'suturar' || (kind === 'control' && p.k >= 0.999)) p.targets.forEach((tg, i) => {
      if (i >= p.stitches) return;
      line(drape(g, [{ x: tg.p.x - tg.normal.x * 1.7, y: tg.p.y - tg.normal.y * 1.7 }, { x: tg.p.x + tg.normal.x * 1.7, y: tg.p.y + tg.normal.y * 1.7 }], 0.022, 0.5), '#14181c', 2.6);
      dot(g.at(tg.p, 0.024), 2.6, '#0e1114');
    });
    if (inst && tool !== 'explore' && tool !== 'suture') {
      const lifted = (kind === 'levantar' || kind === 'transponer') ? LIFT_H * lift * (1 - smooth(0.85, 1, k)) * 0.6 : 0;
      const w = g.at(inst.at, 0.012 + lifted); const [x, y] = r.project([w.x, w.y, w.z]);
      ctx.save(); ctx.lineCap = 'round';
      if (tool === 'scalpel') { ctx.strokeStyle = '#3a4650'; ctx.lineWidth = px(5); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + px(22), y - px(34)); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, px(3.5), 0, Math.PI * 2); ctx.fill(); }
      else { const open = inst.grip || p.demo ? 2 : 8; ctx.strokeStyle = '#7d8a92'; ctx.lineWidth = px(3); for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + px(sd * open + 16), y - px(34)); ctx.stroke(); } }
      ctx.restore();
    }
  };
  const growMemo = (poly: Vec2[]) => { let v = growCache.get(poly); if (!v) { v = grow(poly, 1.14); growCache.set(poly, v); } return v; };

  const raf = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // Etiquetas HTML sobre la imagen.
  const R = rend.current;
  const screenOf = (pt: Vec2, dz: number): { left: number; top: number } | null => {
    if (!R) return null; R.setCamera(camera());
    const w = g.at(pt, dz); const [x, y] = R.project([w.x, w.y, w.z]);
    return { left: (x / cw) * size.w, top: (y / ch) * size.h };
  };
  const chip = (key: string, pt: Vec2, dz: number, tone: 'dark' | 'gold' | 'light', text: React.ReactNode, dy = -14) => {
    const s = screenOf(pt, dz); if (!s) return null;
    return <div key={key} style={{ position: 'absolute', left: s.left, top: s.top + dy, transform: 'translate(-50%,-50%)', pointerEvents: 'none' }}><Chip tone={tone}>{text}</Chip></div>;
  };

  return (
    <div ref={wrapRef} className="absolute inset-0" data-testid="visor-soft">
      <canvas ref={canvasRef} width={cw} height={ch} data-testid="visor-guiado" style={{ width: '100%', height: '100%', display: 'block', touchAction: tool === 'explore' ? 'none' : 'none', cursor: tool === 'explore' ? 'grab' : 'crosshair' }} />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" data-ver={ver}>
        {showPlan && stage === 1 && p.marks.map((m, i) => def.markLabels[i] ? chip(`m${i}`, m, 0.03, 'light', def.markLabels[i], -22) : null)}
        {kind === 'incision' && p.guides && p.trace < 0.5 && incisionPaths[0]?.[0] && chip('start', incisionPaths[0][0], 0.05, 'dark', 'Empieza aquí', -22)}
        {kind === 'levantar' && p.guides && lift < 0.02 && chip('lift', centroid, 0.06, 'dark', 'Sujeta y arrastra hacia arriba', 24)}
        {kind === 'transponer' && p.guides && p.k < 0.02 && chip('mv', centroid, 0.16, 'dark', `Sujeta y ${t0?.kind === 'rotate' ? 'gira' : 'desliza'}`, 24)}
        {(kind === 'levantar' || kind === 'transponer') && t0 && p.k > 0.01 && chip('deg', applyTransform(centroid, t0, p.k), 0.14, 'gold', t0.kind === 'rotate' ? `${Math.abs(deg(t0.angle * p.k)).toFixed(0)}°` : `${(Math.hypot(t0.vec.x, t0.vec.y) * p.k).toFixed(1).replace('.', ',')} mm`)}
        {kind === 'suturar' && p.targets.map((tg, i) => {
          if (i < p.stitches) return null;
          const s = screenOf(tg.p, 0.03); if (!s) return null;
          const next = i === p.stitches;
          return (
            <button key={i} type="button" data-testid={`punto-${i + 1}`} aria-label={`Punto ${i + 1}`} disabled={!next} onClick={() => p.onStitch(i)}
              style={{ position: 'absolute', left: s.left, top: s.top, transform: 'translate(-50%,-50%)', pointerEvents: 'auto', width: 28, height: 28, borderRadius: 999, border: `2px solid ${next ? '#0b1e3d' : '#aab3b8'}`, background: next ? '#fff' : 'rgba(255,255,255,.7)', color: next ? '#0b1e3d' : '#8a949a', fontSize: 12, fontWeight: 600, cursor: next ? 'pointer' : 'default', boxShadow: next ? '0 0 0 4px rgba(11,30,61,.15)' : 'none' }}>{i + 1}</button>
          );
        })}
      </div>
    </div>
  );
}

const growCache = new WeakMap<Vec2[], Vec2[]>();
export type { GuidedView };
