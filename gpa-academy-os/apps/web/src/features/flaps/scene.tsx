import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import { applyToPoly, bedPolys, closingHull, deg, donorClosure, transferDrag, type FlapDesign, type FlapCaseDef, type Transform, type Vec2 } from '@gpa/shared';
import { OVERLAY_Z } from '../scene/skinTextures';

const Z = OVERLAY_Z;
const shapeOf = (pts: Vec2[]) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)));
const l3 = (pts: Vec2[], z = Z): [number, number, number][] => pts.map((p) => [p.x, p.y, z]);
const closed = (pts: Vec2[]) => [...pts, pts[0]];

const GOLD = '#e6c56a';
const flapMaterial = new THREE.MeshPhysicalMaterial({ color: '#e58f78', roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ffc2ad'), envMapIntensity: 0.6 });
const bedMaterial = new THREE.MeshPhysicalMaterial({ color: '#4f0c18', roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 });

/** Superficie plana apoyada sobre la piel (marcas, zonas, guías). */
function Poly({ pts, color, opacity = 1, z = Z }: { pts: Vec2[]; color: string; opacity?: number; z?: number }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(shapeOf(pts)), [pts]);
  return <mesh geometry={geo} position={[0, 0, z]} renderOrder={2}><meshStandardMaterial color={color} transparent={opacity < 1} opacity={opacity} roughness={0.55} polygonOffset polygonOffsetFactor={-2} depthWrite={opacity >= 1} side={THREE.DoubleSide} /></mesh>;
}

function WoundBed({ pts }: { pts: Vec2[] }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(shapeOf(pts)), [pts]);
  return <mesh geometry={geo} material={bedMaterial} position={[0, 0, Z - 0.1]} renderOrder={2} />;
}

/** Colgajo con espesor y bisel: una lámina de piel que se levanta, no un polígono pintado. */
function FlapSlab({ poly, z = Z + 0.1 }: { poly: Vec2[]; z?: number }) {
  const geo = useMemo(() => new THREE.ExtrudeGeometry(shapeOf(poly), { depth: 0.8, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 3, curveSegments: 1 }), [poly]);
  return <mesh geometry={geo} material={flapMaterial} position={[0, 0, z]} castShadow receiveShadow />;
}

/** Pieza que se transfiere: grupos anidados (giro alrededor del pivote o traslación) y elevación en el vuelo. */
function MovingPiece({ poly, t, k, final }: { poly: Vec2[]; t: Transform; k: number; final: boolean }) {
  const lift = Math.sin(Math.PI * k) * 3.4;
  const rim = (
    <>
      <FlapSlab poly={poly} />
      <Line points={l3(closed(poly), Z + 1.25)} color={final ? '#17315f' : '#7a2630'} lineWidth={final ? 2.2 : 1.8} dashed={final} dashSize={0.55} gapSize={0.45} />
    </>
  );
  if (t.kind === 'rotate') {
    return <group position={[t.pivot.x, t.pivot.y, lift]}><group rotation={[0, 0, t.angle * k]}><group position={[-t.pivot.x, -t.pivot.y, 0]}>{rim}</group></group></group>;
  }
  return <group position={[t.vec.x * k, t.vec.y * k, lift]}>{rim}</group>;
}

/** Guía didáctica del movimiento: arco y sector barridos (giro) o flecha (avance/desplazamiento). */
function MotionGuide({ poly, t, k }: { poly: Vec2[]; t: Transform; k: number }) {
  return t.kind === 'rotate' ? <RotateGuide poly={poly} pivot={t.pivot} angle={t.angle} k={k} /> : <TranslateGuide poly={poly} vec={t.vec} k={k} />;
}

function RotateGuide({ poly, pivot, angle, k }: { poly: Vec2[]; pivot: Vec2; angle: number; k: number }) {
  const z = Z + 0.45;
  {
    let far = poly[0], R = 0;
    for (const p of poly) { const d = Math.hypot(p.x - pivot.x, p.y - pivot.y); if (d > R) { R = d; far = p; } }
    const a0 = Math.atan2(far.y - pivot.y, far.x - pivot.x);
    const arc = (frac: number): [number, number, number][] => {
      const n = Math.max(2, Math.round(48 * Math.max(frac, 0.04)));
      return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + angle * frac * (i / n); return [pivot.x + Math.cos(a) * R, pivot.y + Math.sin(a) * R, z]; });
    };
    const sector = useMemo(() => {
      if (k < 0.01) return null;
      const s = new THREE.Shape(); s.moveTo(pivot.x, pivot.y); s.absarc(pivot.x, pivot.y, R, a0, a0 + angle * k, angle < 0); s.lineTo(pivot.x, pivot.y);
      return new THREE.ShapeGeometry(s, 48);
    }, [k, pivot.x, pivot.y, R, a0, angle]);
    const aEnd = a0 + angle * k, tangent = aEnd + Math.sign(angle) * Math.PI / 2, mid = a0 + angle * k / 2;
    return (
      <group>
        <Line points={arc(1)} color={GOLD} lineWidth={1.2} dashed dashSize={0.9} gapSize={0.7} transparent opacity={0.55} />
        {sector && <mesh geometry={sector} position={[0, 0, Z + 0.35]} renderOrder={3}><meshBasicMaterial color={GOLD} transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
        {k > 0.01 && <Line points={arc(k)} color={GOLD} lineWidth={3} />}
        {k > 0.02 && <mesh position={[pivot.x + Math.cos(aEnd) * R, pivot.y + Math.sin(aEnd) * R, z]} rotation={[0, 0, tangent - Math.PI / 2]}><coneGeometry args={[0.8, 2, 14]} /><meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.6} /></mesh>}
        <mesh position={[pivot.x, pivot.y, z]}><torusGeometry args={[1.1, 0.16, 10, 32]} /><meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.5} metalness={0.6} roughness={0.25} /></mesh>
        <mesh position={[pivot.x, pivot.y, z]}><sphereGeometry args={[0.45, 16, 16]} /><meshStandardMaterial color="#fff2c8" emissive={GOLD} emissiveIntensity={0.7} /></mesh>
        {k > 0.02 && (
          <Html center position={[pivot.x + Math.cos(mid) * R * 0.62, pivot.y + Math.sin(mid) * R * 0.62, Z + 2.2]} style={{ pointerEvents: 'none' }}>
            <span style={{ background: 'rgba(7,20,38,.82)', color: GOLD, border: '1px solid rgba(230,197,106,.5)', borderRadius: 999, padding: '2px 9px', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace', whiteSpace: 'nowrap', backdropFilter: 'blur(4px)' }}>{Math.abs(deg(angle * k)).toFixed(0)}°</span>
          </Html>
        )}
      </group>
    );
  }
}

function TranslateGuide({ poly, vec, k }: { poly: Vec2[]; vec: Vec2; k: number }) {
  const z = Z + 0.45;
  const c = poly.reduce((a, p) => ({ x: a.x + p.x / poly.length, y: a.y + p.y / poly.length }), { x: 0, y: 0 });
  const end = { x: c.x + vec.x, y: c.y + vec.y }, cur = { x: c.x + vec.x * k, y: c.y + vec.y * k };
  const ang = Math.atan2(vec.y, vec.x), len = Math.hypot(vec.x, vec.y);
  return (
    <group>
      <Line points={[[c.x, c.y, z], [end.x, end.y, z]]} color={GOLD} lineWidth={1.2} dashed dashSize={0.9} gapSize={0.7} transparent opacity={0.55} />
      {k > 0.01 && <Line points={[[c.x, c.y, z], [cur.x, cur.y, z]]} color={GOLD} lineWidth={3} />}
      {k > 0.02 && <mesh position={[cur.x, cur.y, z]} rotation={[0, 0, ang - Math.PI / 2]}><coneGeometry args={[0.8, 2, 14]} /><meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.6} /></mesh>}
      {k > 0.02 && (
        <Html center position={[(c.x + cur.x) / 2, (c.y + cur.y) / 2, Z + 2.2]} style={{ pointerEvents: 'none' }}>
          <span style={{ background: 'rgba(7,20,38,.82)', color: GOLD, border: '1px solid rgba(230,197,106,.5)', borderRadius: 999, padding: '2px 9px', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace', whiteSpace: 'nowrap' }}>{(len * k).toFixed(1).replace('.', ',')} mm</span>
        </Html>
      )}
    </group>
  );
}

/**
 * Arrastrar un colgajo con el ratón (ida y vuelta). Se escucha en el lienzo en fase de captura para que la órbita de la cámara
 * y la colocación de marcas no reaccionen cuando el puntero empieza sobre un colgajo.
 */
function PieceDrag({ design, k, onStart, onSet }: { design: FlapDesign; k: number; onStart: () => void; onSet: (k: number) => void }) {
  const { gl, camera, controls } = useThree((s) => ({ gl: s.gl, camera: s.camera, controls: s.controls as { enabled: boolean } | null }));
  const plane = useRef<THREE.Mesh>(null);
  const live = useRef({ design, k, onStart, onSet }); live.current = { design, k, onStart, onSet };
  useEffect(() => {
    const el = gl.domElement, ray = new THREE.Raycaster();
    let fn: ((p: { x: number; y: number }) => number) | null = null, pid = -1;
    const planPoint = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const h = plane.current ? ray.intersectObject(plane.current, false)[0] : undefined;
      if (!h || !plane.current) return null;
      const p = plane.current.worldToLocal(h.point.clone());
      return { x: p.x, y: p.y };
    };
    const pieceAt = (pt: { x: number; y: number }, kk: number) => live.current.design.pieces.findIndex((pc) => {
      const poly = applyToPoly(pc.poly, pc.transform, kk);
      let ins = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) ins = !ins; }
      return ins;
    });
    const inside = (pt: { x: number; y: number }, kk: number) => pieceAt(pt, kk) >= 0;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const pt = planPoint(e); if (!pt || !inside(pt, live.current.k)) return;
      e.stopPropagation(); e.preventDefault();
      if (controls) controls.enabled = false;
      live.current.onStart();
      fn = transferDrag(live.current.design.pieces[Math.max(0, pieceAt(pt, live.current.k))].transform, live.current.k, pt); pid = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      el.dataset.arrastrando = '1';
    };
    const move = (e: PointerEvent) => {
      if (fn && e.pointerId === pid) { const pt = planPoint(e); if (pt) live.current.onSet(fn(pt)); return; }
      const pt = planPoint(e); el.style.cursor = pt && inside(pt, live.current.k) ? 'grab' : '';
    };
    const up = (e: PointerEvent) => {
      if (!fn || e.pointerId !== pid) return;
      fn = null; if (controls) controls.enabled = true;
      setTimeout(() => { delete el.dataset.arrastrando; }, 80);
    };
    el.addEventListener('pointerdown', down, { capture: true }); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', down, { capture: true }); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.style.cursor = ''; if (controls) controls.enabled = true; };
  }, [gl, camera, controls]);
  return <mesh ref={plane} visible={false}><planeGeometry args={[400, 400]} /><meshBasicMaterial /></mesh>;
}

export function FlapScene({ def, marks, design, refDesign, refMarks, showRef, showCompare, anim, drag }: {
  /** Arrastre del colgajo con el ratón. */
  drag?: { k: number; onStart: () => void; onSet: (k: number) => void };
  def: FlapCaseDef; marks: Vec2[]; design: FlapDesign | null; refDesign: FlapDesign | null; refMarks: Vec2[]; showRef: boolean; showCompare: boolean;
  /** `k` ya llega suavizado (easing). */
  anim: { k: number; inc: number; kind: 'transfer' | 'incision' | null };
}) {
  const k = anim.kind === 'transfer' ? anim.k : 0;
  // El defecto donante no queda abierto: al completar la transferencia sus bordes se aproximan y se cierran en una línea suturada.
  const donor = useMemo(() => (design ? donorClosure(design) : null), [design]);
  const closeT = donor ? Math.min(1, Math.max(0, (k - 0.9) / 0.1)) : 0;
  const incFrac = anim.kind === 'incision' ? anim.inc : anim.kind === 'transfer' ? 1 : 0;
  const moved = anim.kind === 'transfer' && anim.k > 0;
  const final = moved && anim.k >= 0.995;
  return (
    <group>
      {design && drag && <PieceDrag design={design} k={drag.k} onStart={drag.onStart} onSet={drag.onSet} />}
      {def.fixed.filter((s) => !(design?.skin && moved && s.kind === 'line')).map((s) => {
        const defect = s.role === 'defect';
        if (s.kind === 'poly') return (
          <group key={s.id}>
            <Poly pts={s.pts} color={defect ? '#5c0f1b' : '#b98b78'} opacity={defect ? 1 : 0.3} z={defect ? Z - 0.25 : Z} />
            <Line points={l3(closed(s.pts), Z + 0.25)} color={defect ? '#ff8f9c' : '#c9d6e8'} lineWidth={defect ? 1.6 : 1.1} dashed={defect} dashSize={1.1} gapSize={0.7} />
          </group>
        );
        if (s.kind === 'circle') {
          const c = s.pts[0]; const pts = Array.from({ length: 49 }, (_, i) => ({ x: c.x + Math.cos((i / 48) * Math.PI * 2) * (s.r ?? 1), y: c.y + Math.sin((i / 48) * Math.PI * 2) * (s.r ?? 1) }));
          return <group key={s.id}>{defect && <Poly pts={pts} color="#5c0f1b" z={Z - 0.25} />}<Line points={l3(pts, Z + 0.25)} color={defect ? '#ff8f9c' : '#c9d6e8'} lineWidth={defect ? 1.6 : 1.1} dashed dashSize={1.1} gapSize={0.7} /></group>;
        }
        if (s.kind === 'line') return <Line key={s.id} points={l3(s.pts, Z + 0.2)} color="#c9d6e8" lineWidth={1} dashed dashSize={1.4} gapSize={1} />;
        return <mesh key={s.id} position={[s.pts[0].x, s.pts[0].y, Z + 0.3]}><sphereGeometry args={[0.6, 14, 14]} /><meshPhysicalMaterial color={s.role === 'pivot' ? '#C9A227' : '#c9d6e8'} roughness={0.3} clearcoat={0.8} /></mesh>;
      })}
      {design && design.skin && moved && closeT <= 0 && bedPolys(design, k).map((poly, i) => <group key={`lecho${i}`}><WoundBed pts={poly} /><Line points={l3(closed(poly), Z + 0.2)} color="#d9485b" lineWidth={1.6} /></group>)}
      {design && design.pieces.map((p) => (
        <group key={p.id}>
          {moved
            ? <>
                {/* Lecho cruento: donde estaba el colgajo queda tejido expuesto. */}
                {!design.skin && closeT <= 0 && <><WoundBed pts={p.poly} /><Line points={l3(closed(p.poly), Z + 0.2)} color="#d9485b" lineWidth={1.6} /></>}
              </>
            : <>
                <Poly pts={p.poly} color={p.tint ?? '#00C2D1'} opacity={p.tint ? 0.34 : 0.2} z={Z + 0.05} />
                <Line points={l3(closed(p.poly), Z + 0.15)} color={p.tint ?? '#00C2D1'} lineWidth={p.tint ? 1.6 : 1.1} dashed dashSize={0.9} gapSize={0.6} />
              </>}
          {p.tag && (() => { const c = p.poly.reduce((a, q) => ({ x: a.x + q.x / p.poly.length, y: a.y + q.y / p.poly.length }), { x: 0, y: 0 }); const m = applyToPoly([c], p.transform, k)[0]; return <Html position={[m.x, m.y, Z + 1]} center style={{ pointerEvents: 'none' }}><span style={{ display: 'inline-flex', width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 999, background: '#071426', color: p.tint ?? '#fff', border: `2px solid ${p.tint ?? '#fff'}`, fontWeight: 700, fontSize: 12, fontFamily: 'IBM Plex Sans, sans-serif' }}>{p.tag}</span></Html>; })()}
        </group>
      ))}
      {design && !moved && design.arcs?.map((a, i) => (
        <group key={`arc${i}`}>
          <Line points={l3(a.pts, Z + 0.3)} color="#00C2D1" lineWidth={2} />
          <Html position={[a.at.x, a.at.y, Z + 1]} center style={{ pointerEvents: 'none' }}><span style={{ background: 'rgba(7,20,38,.85)', color: '#fff', border: '1px solid rgba(0,194,209,.6)', borderRadius: 5, padding: '1px 6px', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}>{a.label}</span></Html>
        </group>
      ))}
      {design && !(design.skin && moved) && design.incisions.map((l, i) => {
        const upto = incFrac >= 1 ? l.length : Math.max(2, Math.round((l.length - 1) * incFrac) + 1);
        if (!(incFrac > 0 || !anim.kind)) return null;
        const pts = l3(l.slice(0, upto), Z + 0.35);
        return <group key={i}><Line points={pts} color="#f3b9b0" lineWidth={5.5} transparent opacity={0.45} /><Line points={pts} color="#4a0b14" lineWidth={2.4} /></group>;
      })}
      {donor && closeT > 0 && closeT < 0.999 && <WoundBed pts={closingHull(donor, closeT)} />}
      {donor && closeT >= 0.999 && (
        <group>
          <Line points={[[donor.a.x, donor.a.y, Z + 0.3], [donor.b.x, donor.b.y, Z + 0.3]]} color="#f3b9b0" lineWidth={5.5} transparent opacity={0.45} />
          <Line points={[[donor.a.x, donor.a.y, Z + 0.35], [donor.b.x, donor.b.y, Z + 0.35]]} color="#4a0b14" lineWidth={2.4} />
          {Array.from({ length: Math.max(2, Math.round(Math.hypot(donor.b.x - donor.a.x, donor.b.y - donor.a.y) / 4)) }, (_, i) => {
                const nn = Math.max(2, Math.round(Math.hypot(donor.b.x - donor.a.x, donor.b.y - donor.a.y) / 4));
            const t = (i + 0.5) / nn, x = donor.a.x + (donor.b.x - donor.a.x) * t, y = donor.a.y + (donor.b.y - donor.a.y) * t;
            return <Line key={`pt${i}`} points={[[x - donor.minor.x * 1.4, y - donor.minor.y * 1.4, Z + 0.4], [x + donor.minor.x * 1.4, y + donor.minor.y * 1.4, Z + 0.4]]} color="#14181c" lineWidth={2.2} />;
          })}
        </group>
      )}
      {design && design.pieces[0] && (anim.kind === 'transfer' || k > 0) && <MotionGuide poly={design.pieces[0].poly} t={design.pieces[0].transform} k={k} />}
      {design && moved && design.pieces.map((p) => <MovingPiece key={p.id} poly={p.poly} t={p.transform} k={k} final={final} />)}
      {showRef && showCompare && refDesign && refDesign.pieces.map((p) => {
        const f = applyToPoly(p.poly, p.transform, 1);
        return <group key={`r${p.id}`}><Poly pts={f} color="#C9A227" opacity={0.3} z={Z + 0.4} /><Line points={l3(closed(f), Z + 0.5)} color={GOLD} lineWidth={1.8} dashed dashSize={1.2} gapSize={0.7} /></group>;
      })}
      {showRef && !showCompare && refMarks.map((m, i) => <mesh key={`rm${i}`} position={[m.x, m.y, Z + 0.4]}><torusGeometry args={[0.9, 0.12, 8, 24]} /><meshStandardMaterial color={GOLD} emissive="#C9A227" emissiveIntensity={0.5} /></mesh>)}
      {marks.map((m, i) => (
        <group key={i} position={[m.x, m.y, Z + 0.5]}>
          <mesh castShadow><sphereGeometry args={[0.75, 24, 24]} /><meshPhysicalMaterial color="#0d2147" roughness={0.18} clearcoat={1} clearcoatRoughness={0.08} /></mesh>
          <mesh position={[0, 0, 0.02]}><ringGeometry args={[0.85, 1.05, 32]} /><meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} transparent opacity={0.9} /></mesh>
        </group>
      ))}
    </group>
  );
}
