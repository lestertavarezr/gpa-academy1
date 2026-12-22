import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  closingHull, type DonorClosure, advanceTrace, angleDelta, applyTransform, deg, dist, fromWorld, nearestOnPolyline, pointInPolygon, polyLength, polyUpTo, rotate, sampleSurface, toWorld,
  type FlapCaseDef, type FlapDesign, type GuidedKind, type GuidedTool, type Transform, type Vec2, bedPolys,
} from '@gpa/shared';
import type { HeadData } from './head';
import { tessellate } from './tissue';
import { attachGestures, demoInstrument } from './gestures';

export type GuidedView = 'work' | 'oblique';

export const EPS = 0.006;      // espesor mínimo de la lámina sobre la piel (unidades de la malla)
export const THK = 0.016;      // espesor visible de la pared del colgajo
export const LIFT_H = 0.2;    // altura máxima al levantar
const GOLD = '#c9a227';

export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Conversión entre el plano de la figura (mm) y la superficie de la cabeza. */
export interface Ground {
  s: number;
  at: (p: Vec2, dz?: number) => THREE.Vector3;
  planOf: (w: THREE.Vector3) => Vec2;
  uvAt: (p: Vec2) => [number, number];
  heightAt: (p: Vec2) => number;
}

export function useGround(head: HeadData, def: FlapCaseDef): Ground {
  return useMemo(() => makeGround(head, def), [head, def.view]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function makeGround(head: HeadData, def: FlapCaseDef): Ground {
  {
    const s = Math.min(0.03, 0.7 / def.view.half);
    const { cx, cy } = def.view;
    const X = (p: Vec2) => (p.x - cx) * s, Y = (p: Vec2) => (p.y - cy) * s;
    const heightAt = (p: Vec2) => sampleSurface(head.field, X(p), Y(p)).z;
    return {
      s,
      heightAt,
      at: (p, dz = 0) => { const w = toWorld(head.frame, X(p), Y(p), heightAt(p) + dz); return new THREE.Vector3(w[0], w[1], w[2]); },
      planOf: (w) => { const f = fromWorld(head.frame, [w.x, w.y, w.z]); return { x: f[0] / s + cx, y: f[1] / s + cy }; },
      uvAt: (p) => { const q = sampleSurface(head.field, X(p), Y(p)); return [q.u, q.v]; },
    };
  }
}

/** Línea de la figura apoyada sobre la superficie (con puntos intermedios para seguir la curvatura). */
export function drape(g: Ground, pts: Vec2[], dz: number, step = 0.8): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(g.at(pts[i], dz));
    if (i + 1 < pts.length) {
      const n = Math.max(1, Math.ceil(dist(pts[i], pts[i + 1]) / step));
      for (let k = 1; k < n; k++) out.push(g.at({ x: pts[i].x + ((pts[i + 1].x - pts[i].x) * k) / n, y: pts[i].y + ((pts[i + 1].y - pts[i].y) * k) / n }, dz));
    }
  }
  return out;
}

export function Chip({ children, tone = 'dark' }: { children: React.ReactNode; tone?: 'dark' | 'gold' | 'light' }) {
  const st = tone === 'gold' ? { background: 'rgba(255,250,235,.96)', color: '#7a5d0a', border: '1px solid rgba(201,162,39,.6)' } : tone === 'light' ? { background: 'rgba(255,255,255,.94)', color: '#0b1e3d', border: '1px solid #c8cdca' } : { background: '#0b1e3d', color: '#fff', border: '1px solid #0b1e3d' };
  return <span style={{ ...st, borderRadius: 5, padding: '3px 8px', fontSize: 13, fontFamily: 'Inter, system-ui, sans-serif', whiteSpace: 'nowrap', pointerEvents: 'none', boxShadow: '0 1px 4px rgba(0,0,0,.18)' }}>{children}</span>;
}

/** Lámina de tejido que se adapta a la superficie: colgajo (con piel de su origen), lecho cruento o relleno de plan. */
function Patch({ g, head, poly, t, k, lift, kind, color, opacity = 1, over }: {
  g: Ground; head: HeadData; poly: Vec2[]; t?: Transform; k: number; lift: number; kind: 'skin' | 'bed' | 'ghost'; color?: string; opacity?: number;
  /** Realce que va encima de la piel del colgajo (el de la sombra va debajo). */
  over?: boolean;
}) {
  const tess = useMemo(() => tessellate(poly), [poly]);
  const maxD = useMemo(() => {
    const a = t ? anchorOf(poly, t) : { x: 0, y: 0 };
    return { a, d: Math.max(1e-6, ...poly.map((p) => dist(p, a))) };
  }, [poly, t]);
  const geo = useMemo(() => {
    const gm = new THREE.BufferGeometry();
    gm.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tess.pts.length * 3), 3));
    const uv = new Float32Array(tess.pts.length * 2);
    tess.pts.forEach((p, i) => { const [u, v] = g.uvAt(p); uv[i * 2] = u; uv[i * 2 + 1] = v; });
    gm.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    gm.setIndex(tess.tris);
    return gm;
  }, [tess, g]);
  const skirt = useMemo(() => {
    const n = tess.boundary.length;
    const gm = new THREE.BufferGeometry();
    gm.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i * 2, i * 2 + 1, j * 2, i * 2 + 1, j * 2 + 1, j * 2); }
    gm.setIndex(idx);
    return gm;
  }, [tess]);
  const outline = useRef<THREE.Vector3[]>([]);
  const lineRef = useRef<any>(null);

  useLayoutEffect(() => {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const sp = skirt.getAttribute('position') as THREE.BufferAttribute;
    const settle = smooth(0.85, 1, k);
    const up = LIFT_H * lift * (1 - settle);
    const base = kind === 'skin' ? EPS : kind === 'bed' ? 0.0025 : over ? EPS + 0.003 : 0.004;
    const pts: THREE.Vector3[] = [];
    tess.pts.forEach((q, i) => {
      const d = t ? applyTransform(q, t, k) : q;
      const w = t ? smooth(0, 1, dist(q, maxD.a) / maxD.d) : 0;
      const v = g.at(d, base + up * w);
      pos.setXYZ(i, v.x, v.y, v.z);
    });
    tess.boundary.forEach((bi, i) => {
      const d = t ? applyTransform(tess.pts[bi], t, k) : tess.pts[bi];
      const w = t ? smooth(0, 1, dist(tess.pts[bi], maxD.a) / maxD.d) : 0;
      const top = g.at(d, base + up * w), bot = g.at(d, base + up * w - THK);
      sp.setXYZ(i * 2, top.x, top.y, top.z); sp.setXYZ(i * 2 + 1, bot.x, bot.y, bot.z);
      pts.push(top);
    });
    pos.needsUpdate = true; sp.needsUpdate = true;
    geo.computeVertexNormals(); geo.computeBoundingSphere(); skirt.computeVertexNormals(); skirt.computeBoundingSphere();
    outline.current = [...pts, pts[0]].map((p) => p.clone().addScaledVector(new THREE.Vector3(...head.frame.n), 0.002));
    lineRef.current?.geometry?.setPositions?.(outline.current.flatMap((p) => [p.x, p.y, p.z]));
  }, [geo, skirt, tess, g, t, k, lift, kind, over, maxD, head.frame.n]);

  const skin = useMemo(() => new THREE.MeshStandardMaterial({ map: head.map, normalMap: head.normalMap, roughness: 0.62, metalness: 0, color: '#fff1ea', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), [head]);
  const bed = useMemo(() => new THREE.MeshStandardMaterial({ color: color ?? '#74121f', roughness: 0.28, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), [color]);
  const ghost = useMemo(() => new THREE.MeshBasicMaterial({ color: color ?? '#27b0c4', transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }), [color, opacity]);
  const wall = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d98d7d', roughness: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), []);
  const noRay = () => null; // las láminas no interceptan el puntero: el gesto se mide sobre la cabeza
  return (
    <group>
      <mesh geometry={geo} material={kind === 'skin' ? skin : kind === 'bed' ? bed : ghost} raycast={noRay} renderOrder={kind === 'ghost' ? 5 : 2} castShadow={false} />
      {kind === 'skin' && <mesh geometry={skirt} material={wall} raycast={noRay} />}
      {kind === 'skin' && <Line ref={lineRef} points={[[0, 0, 0], [0, 0, 0]]} color="#7a2630" lineWidth={1.6} transparent opacity={0.85} />}
    </group>
  );
}

/** Punto de la pieza que permanece unido al tejido al moverla (pivote del giro; para avances, el borde opuesto al movimiento). */
/** Polígono ampliado alrededor de su centroide (sombra que proyecta un colgajo levantado). */
export function grow(poly: Vec2[], f: number): Vec2[] {
  const c = poly.reduce((a, q) => ({ x: a.x + q.x / poly.length, y: a.y + q.y / poly.length }), { x: 0, y: 0 });
  return poly.map((q) => ({ x: c.x + (q.x - c.x) * f, y: c.y + (q.y - c.y) * f }));
}

/** Capas de la sombra (escala respecto al colgajo) y sus polígonos, guardados para no recalcularlos en cada fotograma. */
export const SHADOW = [1.03, 1.08, 1.14] as const;
const shadowCache = new WeakMap<Vec2[], Map<number, Vec2[]>>();
export function shadowOf(poly: Vec2[], f: number): Vec2[] {
  let m = shadowCache.get(poly); if (!m) { m = new Map(); shadowCache.set(poly, m); }
  let v = m.get(f); if (!v) { v = grow(poly, f); m.set(f, v); }
  return v;
}

export const centroidOf = (poly: Vec2[]): Vec2 => poly.reduce((a, q) => ({ x: a.x + q.x / poly.length, y: a.y + q.y / poly.length }), { x: 0, y: 0 });

export function anchorOf(poly: Vec2[], t: Transform): Vec2 {
  if (t.kind === 'rotate') return t.pivot;
  const l = Math.hypot(t.vec.x, t.vec.y) || 1, d = { x: t.vec.x / l, y: t.vec.y / l };
  let best = poly[0], bv = Infinity;
  for (const p of poly) { const v = p.x * d.x + p.y * d.y; if (v < bv) { bv = v; best = p; } }
  return best;
}

function Mark({ g, p, label }: { g: Ground; p: Vec2; label?: string }) {
  const w = useMemo(() => g.at(p, 0.012), [g, p]);
  return (
    <group position={w}>
      <mesh raycast={() => null}><sphereGeometry args={[0.012, 18, 18]} /><meshStandardMaterial color="#0b1e3d" roughness={0.25} metalness={0.1} /></mesh>
      <mesh raycast={() => null}><torusGeometry args={[0.019, 0.0028, 10, 28]} /><meshBasicMaterial color="#fff" /></mesh>
      {label && <Html position={[0, 0.03, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip tone="light">{label}</Chip></Html>}
    </group>
  );
}

/** Instrumento (bisturí o pinzas) con la punta en el origen y el eje largo hacia +Y. */
function Instrument({ tool, grip }: { tool: GuidedTool; grip: boolean }) {
  if (tool === 'scalpel') return (
    <group>
      <mesh position={[0, 0.012, 0]} raycast={() => null}><boxGeometry args={[0.0016, 0.024, 0.008]} /><meshStandardMaterial color="#d8dde0" metalness={0.9} roughness={0.2} /></mesh>
      <mesh position={[0, 0.095, 0]} raycast={() => null}><cylinderGeometry args={[0.0085, 0.007, 0.145, 14]} /><meshStandardMaterial color="#3a4650" metalness={0.5} roughness={0.35} /></mesh>
    </group>
  );
  const open = grip ? 0.008 : 0.05;
  return (
    <group>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * (open * 0.5) * 0.6, 0.06, 0]} rotation={[0, 0, -sd * (open * 0.5)]} raycast={() => null}><boxGeometry args={[0.005, 0.12, 0.011]} /><meshStandardMaterial color="#cfd5d8" metalness={0.9} roughness={0.25} /></mesh>
      ))}
    </group>
  );
}

export interface GuidedSceneProps {
  head: HeadData;
  def: FlapCaseDef;
  design: FlapDesign;
  marks: Vec2[];
  kind: GuidedKind;
  planStage: 0 | 1 | 2 | null;
  tool: GuidedTool;
  guides: boolean;
  trace: number;
  lift: number;
  k: number;
  stitches: number;
  targets: { p: Vec2; normal: Vec2 }[];
  view: GuidedView;
  viewNonce: number;
  onTrace: (mm: number) => void;
  onLift: (v: number) => void;
  onMove: (k: number) => void;
  onStitch: (i: number) => void;
  /** Defecto donante: zona que queda abierta tras mover el colgajo y fracción de cierre (0..1). */
  donor?: DonorClosure | null;
  closure?: number;
  onClose?: (v: number) => void;
  /** Demostración automática: el instrumento lo mueve el programa y los gestos del usuario se ignoran. */
  demo?: boolean;
}

export function GuidedStage(props: GuidedSceneProps) {
  return (
    <Canvas
      data-testid="visor-guiado"
      dpr={[1, 1.75]}
      camera={{ fov: 30, near: 0.05, far: 40 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onCreated={({ gl }) => { gl.outputColorSpace = THREE.SRGBColorSpace; }}
      style={{ touchAction: props.tool === 'explore' ? 'pan-y' : 'none' }}
    >
      <GuidedWorld {...props} />
    </Canvas>
  );
}

function GuidedWorld(p: GuidedSceneProps) {
  const { head, def, design, kind, tool } = p;
  const g = useGround(head, def);
  const headRef = useRef<THREE.Mesh>(null);
  const toolRef = useRef<THREE.Group>(null);
  const gripRef = useRef(false);
  const props = useRef(p); props.current = p;

  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ map: head.map, normalMap: head.normalMap, normalScale: new THREE.Vector2(1, 1), roughness: 0.62, metalness: 0 }), [head]);
  const n = useMemo(() => new THREE.Vector3(...head.frame.n), [head]);
  const e1 = useMemo(() => new THREE.Vector3(...head.frame.e1), [head]);
  const e2 = useMemo(() => new THREE.Vector3(...head.frame.e2), [head]);
  const o = useMemo(() => new THREE.Vector3(...head.frame.o), [head]);

  const moved = p.k > 0;
  const pieces = design.pieces;
  const showFinalSet = kind === 'suturar';
  const closeT = p.donor ? (showFinalSet ? 1 : p.k >= 0.999 ? (p.closure ?? 0) : 0) : 0;
  const k = showFinalSet ? 1 : p.k;
  const lift = showFinalSet ? 0 : p.lift;
  const incisionPaths = design.incisions;
  const totalLen = useMemo(() => incisionPaths.reduce((a, l) => a + polyLength(l), 0), [incisionPaths]);
  const fullPath = useMemo(() => incisionPaths.flat(), [incisionPaths]);

  // ── Cámara ──
  const camPos = (v: GuidedView) => {
    const a = v === 'work' ? 0 : (40 * Math.PI) / 180;
    const D = 3.2;
    return o.clone().addScaledVector(n, D * Math.cos(a)).addScaledVector(e1, -D * Math.sin(a)).addScaledVector(e2, v === 'work' ? 0 : 0.18);
  };
  const { camera, gl } = useThree();
  const controls = useRef<any>(null);
  const anim = useRef<{ pos: THREE.Vector3; t: number } | null>(null);
  useLayoutEffect(() => {
    camera.up.copy(e2);
    if (!anim.current && p.viewNonce === 0) { camera.position.copy(camPos(p.view)); camera.lookAt(o); controls.current?.target.copy(o); controls.current?.update(); }
    else anim.current = { pos: camPos(p.view), t: 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.viewNonce, p.view]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (!a) return;
    a.t = Math.min(1, a.t + dt * 2.2);
    camera.position.lerp(a.pos, 1 - Math.pow(0.0015, dt));
    camera.up.copy(e2); camera.lookAt(o);
    controls.current?.target.copy(o);
    if (camera.position.distanceTo(a.pos) < 0.004) { camera.position.copy(a.pos); anim.current = null; }
  });

  // ── Puntero → superficie ──
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const hitAt = (ev: PointerEvent): THREE.Vector3 | null => {
    const r = gl.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
    const h = headRef.current ? ray.intersectObject(headRef.current, false)[0] : undefined;
    return h ? h.point : null;
  };
  const placeTool = (w: THREE.Vector3 | null) => {
    const grp = toolRef.current; if (!grp) return;
    if (!w) { grp.visible = false; return; }
    grp.visible = true; grp.position.copy(w).addScaledVector(n, 0.004);
    const d = n.clone().multiplyScalar(0.72).addScaledVector(e2, 0.5).addScaledVector(e1, 0.3).normalize();
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  };

  // Acceso para pruebas y vídeo: proyecta un punto del plano de la figura (mm) a píxeles de pantalla.
  useEffect(() => {
    const el = gl.domElement as HTMLCanvasElement & { __guiado?: unknown };
    el.__guiado = {
      proyectar: (pt: Vec2, dz = 0.01): [number, number] => { const v = g.at(pt, dz).project(camera); const r = el.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; },
      trazo: props.current.design.incisions.flat(),
      piezas: props.current.design.pieces.map((pc) => ({ poly: pc.poly, transform: pc.transform })),
      cierre: props.current.donor ?? null,
    };
    return () => { delete el.__guiado; };
  }, [gl, g, camera, design]);

  // Demostración automática: el instrumento sigue la punta del corte, el colgajo o el siguiente punto.
  useFrame(() => {
    const P = props.current;
    if (!P.demo) return;
    const di = demoInstrument(P.design, P.kind, P.trace, P.k, P.stitches, P.targets, P.donor?.center);
    if (!di || di.tool === 'suture') { placeTool(null); return; }
    gripRef.current = di.grip;
    const lifted = (P.kind === 'levantar' || P.kind === 'transponer') ? LIFT_H * P.lift * (1 - smooth(0.85, 1, P.k)) * 0.6 : 0;
    placeTool(g.at(di.at, 0.012 + lifted));
  });
  const gripRef2 = gripRef;
  useEffect(() => {
    const el = gl.domElement;
    return attachGestures<THREE.Vector3>(
      el,
      (ev) => { const w = hitAt(ev); return w ? { plan: g.planOf(w), extra: w } : null; },
      props,
      (pt, grip) => { gripRef2.current = grip; placeTool(pt ? pt.extra : null); },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, g]);

  // ── Elementos dibujados ──
  const t0 = pieces[0]?.transform;
  const showPlan = p.planStage !== null;
  const stage = p.planStage ?? 2;
  const outlinesVisible = p.guides && (showPlan ? stage >= 2 : kind === 'incision' || (kind === 'levantar' && lift < 0.02));
  const tracedPaths = useMemo(() => {
    const out: Vec2[][] = []; let rest = p.trace;
    for (const l of incisionPaths) { const L = polyLength(l); if (rest <= 0) break; out.push(rest >= L ? l : polyUpTo(l, rest)); rest -= L; }
    return out;
  }, [incisionPaths, p.trace]);
  const showIncisionDone = kind !== 'caso' && kind !== 'plan' && kind !== 'incision';
  const start = fullPath[0];
  const guideArc = useMemo(() => {
    if (!t0 || t0.kind !== 'rotate' || !pieces[0]) return null;
    let far = pieces[0].poly[0], R = 0;
    for (const q of pieces[0].poly) { const d = dist(q, t0.pivot); if (d > R) { R = d; far = q; } }
    const a0 = Math.atan2(far.y - t0.pivot.y, far.x - t0.pivot.x);
    const pts = (frac: number) => Array.from({ length: 41 }, (_, i) => ({ x: t0.pivot.x + Math.cos(a0 + t0.angle * frac * (i / 40)) * R, y: t0.pivot.y + Math.sin(a0 + t0.angle * frac * (i / 40)) * R }));
    return { full: pts(1), part: pts(Math.max(p.k, 0.001)), end: pts(Math.max(p.k, 0.001))[40], R, a0 };
  }, [t0, pieces, p.k]);
  const centroid = useMemo(() => { const q = pieces[0]?.poly ?? []; return q.reduce((a, c) => ({ x: a.x + c.x / q.length, y: a.y + c.y / q.length }), { x: 0, y: 0 }); }, [pieces]);

  return (
    <>
      <hemisphereLight args={['#ffffff', '#d8c6bb', 0.95]} />
      <directionalLight position={[2.5, 4, 5]} intensity={2.3} color="#fffaf5" />
      <directionalLight position={[-4, 1.5, 3]} intensity={0.6} color="#fff4ec" />
      <directionalLight position={[0, -2, 4]} intensity={0.3} />
      <directionalLight position={[-3, 3, -4]} intensity={1.1} color="#e6f0ff" />
      <mesh ref={headRef} geometry={head.geometry} material={headMat} />

      {/* Defecto: lecho de herida. */}
      {def.defect.length > 2 && <Patch g={g} head={head} poly={def.defect} k={0} lift={0} kind="bed" />}
      {def.fixed.filter((s) => s.kind === 'circle').map((s) => <Patch key={s.id} g={g} head={head} poly={Array.from({ length: 40 }, (_, i) => ({ x: s.pts[0].x + Math.cos((i / 40) * Math.PI * 2) * (s.r ?? 1), y: s.pts[0].y + Math.sin((i / 40) * Math.PI * 2) * (s.r ?? 1) }))} k={0} lift={0} kind="bed" />)}

      {/* Lecho donde estaba cada colgajo + el colgajo. */}
      {(k > 0 || lift > 0.001) && closeT <= 0 && bedPolys(design, k).map((poly, i) => <Patch key={`b${i}`} g={g} head={head} poly={poly} k={0} lift={0} kind="bed" />)}
      {closeT > 0 && closeT < 0.999 && p.donor && <Patch g={g} head={head} poly={closingHull(p.donor, closeT)} k={0} lift={0} kind="bed" />}
      {closeT >= 0.999 && p.donor && (
        <group>
          <Line points={drape(g, [p.donor.a, p.donor.b], 0.012, 0.6)} color="#ffffff" lineWidth={6.4} transparent opacity={0.62} />
          <Line points={drape(g, [p.donor.a, p.donor.b], 0.014, 0.6)} color="#6d0a18" lineWidth={3.2} />
        </group>
      )}
      {/* Sombra del colgajo levantado: tres capas para que el borde se difumine. */}
      {lift > 0.02 && k < 0.9 && pieces.flatMap((pc) => SHADOW.map((f) => <Patch key={`s${pc.id}${f}`} g={g} head={head} poly={shadowOf(pc.poly, f)} t={pc.transform} k={k} lift={0} kind="ghost" color="#1a0b0b" opacity={0.1 * lift * (1 - smooth(0.6, 0.9, k))} />))}
      {!(showPlan && stage < 2) && pieces.map((pc) => <Patch key={pc.id} g={g} head={head} poly={pc.poly} t={pc.transform} k={k} lift={lift} kind="skin" />)}

      {/* Referencias fijas */}
      {(p.guides || showPlan) && def.fixed.map((s) => {
        if (s.kind === 'line') return design.skin && k > 0.001 ? null : <Line key={s.id} points={drape(g, s.pts, 0.012)} color="#51606b" lineWidth={1.4} dashed dashSize={0.02} gapSize={0.014} />;
        if (s.kind === 'point' && s.role === 'pivot') return <mesh key={s.id} position={g.at(s.pts[0], 0.014)} raycast={() => null}><sphereGeometry args={[0.011, 14, 14]} /><meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.5} /></mesh>;
        if (s.kind === 'poly') return <Line key={s.id} points={drape(g, [...s.pts, s.pts[0]], 0.012)} color="#d94a5e" lineWidth={1.6} dashed dashSize={0.02} gapSize={0.012} />;
        return null;
      })}

      {/* Plan: marcas y contornos */}
      {showPlan && stage >= 1 && p.marks.map((m, i) => <Mark key={i} g={g} p={m} label={stage === 1 ? def.markLabels[i] : undefined} />)}
      {outlinesVisible && pieces.map((pc) => <Patch key={`g${pc.id}`} g={g} head={head} poly={pc.poly} k={0} lift={0} kind="ghost" over color={pc.tint ?? '#00c2d1'} opacity={pc.tint ? 0.36 : 0.3} />)}
      {outlinesVisible && pieces.map((pc) => <Line key={`o${pc.id}`} points={drape(g, [...pc.poly, pc.poly[0]], 0.014)} color={pc.tint ?? '#007c89'} lineWidth={2} dashed dashSize={0.016} gapSize={0.01} />)}
      {/* Ángulos de los miembros de la Z (plan) */}
      {(showPlan && stage === 1) && p.guides && design.arcs?.map((a, i) => (
        <group key={`arc${i}`}>
          <Line points={drape(g, a.pts, 0.02, 0.6)} color="#00a3b1" lineWidth={2.2} />
          <Html position={g.at(a.at, 0.05)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip tone="dark">{a.label}</Chip></Html>
        </group>
      ))}
      {/* Letras A/B sobre los colgajos (siguen al colgajo) */}
      {p.guides && !(showPlan && stage < 2) && kind !== 'suturar' && pieces.map((pc) => pc.tag ? (
        <Html key={`tag${pc.id}`} position={g.at(applyTransform(centroidOf(pc.poly), pc.transform, k), 0.05 + 0.11 * lift * (1 - smooth(0.85, 1, k)))} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
          <span style={{ display: 'inline-flex', width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 999, background: '#071426', color: pc.tint ?? '#fff', border: `2px solid ${pc.tint ?? '#fff'}`, fontWeight: 700, fontSize: 13, fontFamily: 'Inter, system-ui, sans-serif' }}>{pc.tag}</span>
        </Html>
      ) : null)}
      {(showPlan && stage >= (design.arcs ? 1 : 2) || kind === 'incision') && p.guides && !(design.skin && k > 0.001) && incisionPaths.map((l, i) => (
        <group key={`gi${i}`}>
          <Line points={drape(g, l, 0.015)} color="#ffffff" lineWidth={4.6} transparent opacity={0.65} />
          <Line points={drape(g, l, 0.016)} color="#0b1e3d" lineWidth={2} dashed dashSize={0.02} gapSize={0.012} />
        </group>
      ))}

      {/* Incisión trazada */}
      {!(design.skin && k > 0.001) && (showIncisionDone ? incisionPaths : tracedPaths).map((l, i) => (
        <group key={`inc${i}`}>
          <Line points={drape(g, l, 0.012)} color="#ffffff" lineWidth={6.4} transparent opacity={0.62} />
          <Line points={drape(g, l, 0.014)} color="#6d0a18" lineWidth={3.2} />
        </group>
      ))}
      {kind === 'incision' && p.guides && p.trace < 0.5 && start && <Html position={g.at(start, 0.05)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip>Empieza aquí</Chip></Html>}
      {kind === 'incision' && start && p.trace < totalLen && <mesh position={g.at(polyUpToEnd(incisionPaths, p.trace), 0.02)} raycast={() => null}><sphereGeometry args={[0.009, 12, 12]} /><meshBasicMaterial color="#fff" /></mesh>}

      {/* Guía del movimiento */}
      {(kind === 'levantar' || kind === 'transponer') && t0 && (guideArc ? (
        <group>
          <Line points={drape(g, guideArc.full, 0.03, 1.2)} color={GOLD} lineWidth={1.6} dashed dashSize={0.02} gapSize={0.014} transparent opacity={0.8} />
          {p.k > 0.01 && <Line points={drape(g, guideArc.part, 0.032, 1.2)} color={GOLD} lineWidth={3.4} />}
          {t0.kind === 'rotate' && <mesh position={g.at(t0.pivot, 0.03)} raycast={() => null}><torusGeometry args={[0.02, 0.0035, 10, 28]} /><meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.6} /></mesh>}
          {p.k > 0.01 && <Html position={g.at(applyTransform(centroid, t0, p.k), 0.14)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip tone="gold">{Math.abs(deg((t0.kind === 'rotate' ? t0.angle : 0) * p.k)).toFixed(0)}°</Chip></Html>}
        </group>
      ) : t0.kind === 'translate' ? (
        <group>
          <Line points={drape(g, [centroid, { x: centroid.x + t0.vec.x, y: centroid.y + t0.vec.y }], 0.03, 1.2)} color={GOLD} lineWidth={1.8} dashed dashSize={0.02} gapSize={0.014} transparent opacity={0.85} />
          {p.k > 0.01 && <Line points={drape(g, [centroid, { x: centroid.x + t0.vec.x * p.k, y: centroid.y + t0.vec.y * p.k }], 0.032, 1.2)} color={GOLD} lineWidth={3.4} />}
          {p.k > 0.01 && <Html position={g.at({ x: centroid.x + t0.vec.x * p.k / 2, y: centroid.y + t0.vec.y * p.k / 2 }, 0.14)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip tone="gold">{(Math.hypot(t0.vec.x, t0.vec.y) * p.k).toFixed(1).replace('.', ',')} mm</Chip></Html>}
        </group>
      ) : null)}
      {kind === 'levantar' && p.guides && lift < 0.02 && <Html position={g.at(centroid, 0.06)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip>Sujeta y arrastra hacia arriba</Chip></Html>}
      {kind === 'transponer' && p.guides && p.k < 0.02 && <Html position={g.at(centroid, 0.16)} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}><Chip>Sujeta y {t0?.kind === 'rotate' ? 'gira' : 'desliza'}</Chip></Html>}

      {/* Sutura */}
      {(kind === 'suturar' || (kind === 'control' && p.k >= 0.999)) && p.targets.map((tg, i) => {
        const done = i < p.stitches;
        const a = { x: tg.p.x - tg.normal.x * 1.7, y: tg.p.y - tg.normal.y * 1.7 }, b = { x: tg.p.x + tg.normal.x * 1.7, y: tg.p.y + tg.normal.y * 1.7 };
        return done ? (
          <group key={i}>
            <Line points={drape(g, [a, b], 0.022, 0.5)} color="#14181c" lineWidth={2.6} />
            <mesh position={g.at(tg.p, 0.024)} raycast={() => null}><sphereGeometry args={[0.0065, 10, 10]} /><meshStandardMaterial color="#0e1114" roughness={0.4} /></mesh>
          </group>
        ) : kind === 'suturar' ? (
          <Html key={i} position={g.at(tg.p, 0.03)} center zIndexRange={[30, 0]}>
            <button
              type="button"
              className={`stitch-target${i === p.stitches ? ' next' : ''}`}
              data-testid={`punto-${i + 1}`}
              aria-label={`Punto ${i + 1}`}
              disabled={i !== p.stitches}
              onClick={() => p.onStitch(i)}
              style={{ width: 28, height: 28, borderRadius: 999, border: `2px solid ${i === p.stitches ? '#0b1e3d' : '#aab3b8'}`, background: i === p.stitches ? '#fff' : 'rgba(255,255,255,.7)', color: i === p.stitches ? '#0b1e3d' : '#8a949a', fontSize: 12, fontWeight: 600, cursor: i === p.stitches ? 'pointer' : 'default', boxShadow: i === p.stitches ? '0 0 0 4px rgba(11,30,61,.15)' : 'none' }}
            >{i + 1}</button>
          </Html>
        ) : null;
      })}

      {/* Instrumento que sigue al puntero */}
      <group ref={toolRef} visible={false} scale={1.5}>{tool !== 'explore' && tool !== 'suture' && <Instrument tool={tool} grip={gripRef.current || !!p.demo} />}</group>

      <OrbitControls ref={controls} makeDefault enabled={tool === 'explore'} enablePan={false} enableDamping dampingFactor={0.12} target={o} minDistance={0.8} maxDistance={4.2} minPolarAngle={0.25} maxPolarAngle={Math.PI - 0.25} rotateSpeed={0.7}
        onStart={() => { anim.current = null; }} />
      <GripSync gripRef={gripRef} />
    </>
  );
}

function GripSync({ gripRef }: { gripRef: React.MutableRefObject<boolean> }) { void gripRef; return null; }
function fullPathLen(d: FlapDesign): number { return d.incisions.reduce((a, l) => a + polyLength(l), 0); }
/** Punto de la incisión (en toda la secuencia) correspondiente a la longitud recorrida. */
function polyUpToEnd(paths: Vec2[][], s: number): Vec2 {
  let rest = s;
  for (const l of paths) { const L = polyLength(l); if (rest <= L) { const pts = polyUpTo(l, rest); return pts[pts.length - 1]; } rest -= L; }
  const last = paths[paths.length - 1]; return last[last.length - 1];
}
void rotate;
