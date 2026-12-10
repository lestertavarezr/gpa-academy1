import { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { EDGE, WOUND_HALF, needlePath, type SPass, type SutureCaseDef, type Vec2 } from '@gpa/shared';
import { OVERLAY_Z } from '../scene/skinTextures';
import { tissueToView } from './useSutureLab';

const Z = OVERLAY_Z;
/** La profundidad se dibuja comprimida (0,22×) para que la aguja no quede oculta bajo la piel opaca. */
const DEPTH_VIS = 0.22;

export function SutureScene({ def, passes, pending, loops, approach, reference, showCompare, needleT }: {
  def: SutureCaseDef; passes: SPass[]; pending: Vec2 | null; loops: number[]; approach: number; reference: SPass[] | null; showCompare: boolean; needleT: number | null;
}) {
  const circle = def.layout === 'circle';
  const e = EDGE - approach / 2;
  const pathOf = (p: SPass): [number, number, number][] => needlePath(p).map((q) => { const v = tissueToView({ x: q.x, y: q.y }, approach); return [v.x, v.y, Z + 0.9 + q.z * DEPTH_VIS]; });
  const surf = (q: Vec2, z = Z + 0.9): [number, number, number] => { const v = tissueToView(q, approach); return [v.x, v.y, z]; };
  const woundGeo = useMemo(() => new THREE.PlaneGeometry(60, Math.max(0.01, e * 2)), [e]);
  const needle = (() => {
    if (needleT === null || !passes.length) return null;
    const i = Math.min(passes.length - 1, Math.floor(needleT));
    const f = needleT >= passes.length ? 1 : needleT - i;
    const path = pathOf(passes[i]);
    return path[Math.min(path.length - 1, Math.round(f * (path.length - 1)))];
  })();
  return (
    <group>
      {!circle && e > 0 && <mesh geometry={woundGeo} position={[0, 0, -0.6]}><meshStandardMaterial color="#4a0f1a" roughness={0.6} /></mesh>}
      {!circle && <>
        <Line points={[[-WOUND_HALF, e, Z + 0.2], [WOUND_HALF, e, Z + 0.2]]} color="#5a1a1a" lineWidth={2} />
        <Line points={[[-WOUND_HALF, -e, Z + 0.2], [WOUND_HALF, -e, Z + 0.2]]} color="#5a1a1a" lineWidth={2} />
      </>}
      {circle && <Line points={Array.from({ length: 65 }, (_, i) => [Math.cos((i / 64) * Math.PI * 2) * 8, Math.sin((i / 64) * Math.PI * 2) * 8, Z + 0.2] as [number, number, number])} color="#5a1a1a" lineWidth={1.6} dashed dashSize={1} gapSize={0.7} />}
      {showCompare && reference && reference.map((p, i) => <Line key={`r${i}`} points={needlePath(p).map((q) => [q.x, q.y, Z + 1.1 + q.z * DEPTH_VIS] as [number, number, number])} color="#e6c56a" lineWidth={2} dashed dashSize={1.2} gapSize={0.8} />)}
      {passes.map((p, i) => (
        <group key={i}>
          <Line points={pathOf(p)} color="#0B1E3D" lineWidth={3} />
          <mesh position={surf(p.entry)}><sphereGeometry args={[0.8, 16, 16]} /><meshPhysicalMaterial color="#0B1E3D" roughness={0.3} clearcoat={0.8} /></mesh>
          <mesh position={surf(p.exit)}><sphereGeometry args={[0.8, 16, 16]} /><meshPhysicalMaterial color="#00C2D1" roughness={0.3} clearcoat={0.8} /></mesh>
          {loops.includes(i) && <mesh position={surf(p.exit)}><torusGeometry args={[1.5, 0.14, 8, 24]} /><meshStandardMaterial color="#C9A227" emissive="#C9A227" emissiveIntensity={0.4} /></mesh>}
        </group>
      ))}
      {pending && <mesh position={surf(pending)}><sphereGeometry args={[0.9, 16, 16]} /><meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.3} /></mesh>}
      {needle && <mesh position={needle}><capsuleGeometry args={[0.28, 2.2, 6, 12]} /><meshPhysicalMaterial color="#e6c56a" metalness={0.9} roughness={0.2} /></mesh>}
    </group>
  );
}
