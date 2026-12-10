import { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { applyToPoly, type FlapDesign, type FlapCaseDef, type Transform, type Vec2 } from '@gpa/shared';
import { OVERLAY_Z } from '../scene/skinTextures';

const Z = OVERLAY_Z;
const shapeOf = (pts: Vec2[]) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)));
const l3 = (pts: Vec2[], z = Z): [number, number, number][] => pts.map((p) => [p.x, p.y, z]);

function Poly({ pts, color, opacity = 1, z = Z, lift = 0 }: { pts: Vec2[]; color: string; opacity?: number; z?: number; lift?: number }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(shapeOf(pts)), [pts]);
  return <mesh geometry={geo} position={[0, 0, z + lift]} renderOrder={2}><meshStandardMaterial color={color} transparent={opacity < 1} opacity={opacity} roughness={0.55} polygonOffset polygonOffsetFactor={-2} side={THREE.DoubleSide} /></mesh>;
}

/** Pieza que se transfiere: se rota/traslada con grupos anidados y se levanta durante el movimiento. */
function MovingPiece({ poly, t, k }: { poly: Vec2[]; t: Transform; k: number }) {
  const lift = Math.sin(Math.PI * k) * 3;
  if (t.kind === 'rotate') {
    return <group position={[t.pivot.x, t.pivot.y, lift]}><group rotation={[0, 0, t.angle * k]}><group position={[-t.pivot.x, -t.pivot.y, 0]}><Poly pts={poly} color="#e9a58b" z={Z + 0.12} /><Line points={l3([...poly, poly[0]], Z + 0.2)} color="#5a1a1a" lineWidth={1.6} /></group></group></group>;
  }
  return <group position={[t.vec.x * k, t.vec.y * k, lift]}><Poly pts={poly} color="#e9a58b" z={Z + 0.12} /><Line points={l3([...poly, poly[0]], Z + 0.2)} color="#5a1a1a" lineWidth={1.6} /></group>;
}

export function FlapScene({ def, marks, design, refDesign, refMarks, showRef, showCompare, anim }: {
  def: FlapCaseDef; marks: Vec2[]; design: FlapDesign | null; refDesign: FlapDesign | null; refMarks: Vec2[]; showRef: boolean; showCompare: boolean;
  anim: { k: number; inc: number; kind: 'transfer' | 'incision' | null };
}) {
  const k = anim.kind === 'transfer' ? anim.k : 0;
  const incFrac = anim.kind === 'incision' ? anim.inc : anim.kind === 'transfer' ? 1 : 0;
  const moved = anim.kind === 'transfer' && anim.k > 0;
  return (
    <group>
      {def.fixed.map((s) => {
        if (s.kind === 'poly') return <group key={s.id}><Poly pts={s.pts} color={s.role === 'defect' ? '#6e1620' : '#b98b78'} opacity={s.role === 'defect' ? 0.95 : 0.35} /><Line points={l3([...s.pts, s.pts[0]], Z + 0.25)} color={s.role === 'defect' ? '#ff9a9a' : '#c9d6e8'} lineWidth={1.2} dashed={s.role === 'defect'} dashSize={1.1} gapSize={0.7} /></group>;
        if (s.kind === 'circle') { const c = s.pts[0]; const pts = Array.from({ length: 49 }, (_, i) => ({ x: c.x + Math.cos((i / 48) * Math.PI * 2) * (s.r ?? 1), y: c.y + Math.sin((i / 48) * Math.PI * 2) * (s.r ?? 1) })); return <group key={s.id}>{s.role === 'defect' && <Poly pts={pts} color="#6e1620" opacity={0.95} />}<Line points={l3(pts, Z + 0.25)} color={s.role === 'defect' ? '#ff9a9a' : '#c9d6e8'} lineWidth={1.2} dashed dashSize={1.1} gapSize={0.7} /></group>; }
        if (s.kind === 'line') return <Line key={s.id} points={l3(s.pts, Z + 0.2)} color="#c9d6e8" lineWidth={1} dashed dashSize={1.4} gapSize={1} />;
        return <mesh key={s.id} position={[s.pts[0].x, s.pts[0].y, Z + 0.3]}><sphereGeometry args={[0.6, 12, 12]} /><meshStandardMaterial color={s.role === 'pivot' ? '#C9A227' : '#c9d6e8'} /></mesh>;
      })}
      {design && design.pieces.map((p) => (
        <group key={p.id}>
          <Poly pts={p.poly} color="#00C2D1" opacity={moved ? 0.12 : 0.22} z={Z + 0.05} />
          <Line points={l3([...p.poly, p.poly[0]], Z + 0.15)} color="#00C2D1" lineWidth={1.1} dashed dashSize={0.9} gapSize={0.6} />
        </group>
      ))}
      {design && design.incisions.map((l, i) => {
        const upto = incFrac >= 1 ? l.length : Math.max(2, Math.round((l.length - 1) * incFrac) + 1);
        return incFrac > 0 || !anim.kind ? <Line key={i} points={l3(l.slice(0, upto), Z + 0.35)} color="#0B1E3D" lineWidth={2.4} /> : null;
      })}
      {design && moved && design.pieces.map((p) => <MovingPiece key={p.id} poly={p.poly} t={p.transform} k={k} />)}
      {showRef && showCompare && refDesign && refDesign.pieces.map((p) => <group key={`r${p.id}`}><Poly pts={applyToPoly(p.poly, p.transform, 1)} color="#C9A227" opacity={0.3} z={Z + 0.4} /><Line points={l3([...applyToPoly(p.poly, p.transform, 1), p.poly[0] && applyToPoly(p.poly, p.transform, 1)[0]], Z + 0.5)} color="#e6c56a" lineWidth={1.6} dashed dashSize={1.2} gapSize={0.7} /></group>)}
      {showRef && !showCompare && refMarks.map((m, i) => <mesh key={`rm${i}`} position={[m.x, m.y, Z + 0.4]}><torusGeometry args={[0.9, 0.12, 8, 24]} /><meshStandardMaterial color="#e6c56a" emissive="#C9A227" emissiveIntensity={0.4} /></mesh>)}
      {marks.map((m, i) => (
        <group key={i} position={[m.x, m.y, Z + 0.5]}>
          <mesh><sphereGeometry args={[0.75, 20, 20]} /><meshPhysicalMaterial color="#0B1E3D" roughness={0.3} clearcoat={0.8} /></mesh>
          <mesh position={[0, 0, 0.02]}><ringGeometry args={[0.85, 1.05, 24]} /><meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} /></mesh>
        </group>
      ))}
    </group>
  );
}
