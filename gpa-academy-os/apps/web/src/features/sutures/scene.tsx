import { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { EDGE, WOUND_HALF, needlePath, type SPass, type SutureCaseDef, type Vec2 } from '@gpa/shared';
import { OVERLAY_Z } from '../scene/skinTextures';
import { tissueToView } from './useSutureLab';
import { TendonBase } from './tendon';

const Z = OVERLAY_Z;
/** La profundidad se dibuja comprimida (0,22×) para que la aguja no quede oculta bajo la piel opaca. */
const DEPTH_VIS = 0.22;

const threadMaterial = new THREE.MeshPhysicalMaterial({ color: '#15306a', roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
const needleMaterial = new THREE.MeshPhysicalMaterial({ color: '#e9edf5', metalness: 1, roughness: 0.16 });

/** Hilo como tubo con brillo (no una línea plana). */
function Thread({ points }: { points: [number, number, number][] }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 48, 0.13, 8, false), [points]);
  return <mesh geometry={geo} material={threadMaterial} castShadow />;
}

/** Aguja curva de punta fina, orientada según el avance. */
function Needle({ at, heading }: { at: [number, number, number]; heading: number }) {
  return (
    <group position={at} rotation={[0, 0, heading]}>
      <mesh rotation={[Math.PI / 2, 0, -Math.PI / 2 - 0.9]} position={[-0.6, 0, 1.1]} material={needleMaterial} castShadow>
        <torusGeometry args={[1.9, 0.11, 10, 40, 1.8]} />
      </mesh>
    </group>
  );
}

export function SutureScene({ def, tissue = 'piel', passes, pending, loops, approach, reference, showCompare, needleT, onPick }: {
  def: SutureCaseDef; tissue?: 'piel' | 'tendon'; passes: SPass[]; pending: Vec2 | null; loops: number[]; approach: number; reference: SPass[] | null; showCompare: boolean; needleT: number | null;
  /** Solo con tendón: el tendón recibe los clics (con piel los recibe el bloque de piel del escenario). */
  onPick?: (p: { x: number; y: number }) => void;
}) {
  const tendon = tissue === 'tendon';
  const top = tendon ? 1.0 : Z + 0.9;
  const circle = def.layout === 'circle';
  const e = EDGE - approach / 2;
  const pathOf = (p: SPass): [number, number, number][] => needlePath(p).map((q) => { const v = tissueToView({ x: q.x, y: q.y }, approach); return [v.x, v.y, top + q.z * DEPTH_VIS]; });
  const surf = (q: Vec2, z = top): [number, number, number] => { const v = tissueToView(q, approach); return [v.x, v.y, z]; };
  const woundGeo = useMemo(() => new THREE.PlaneGeometry(60, Math.max(0.01, e * 2)), [e]);
  const needle = (() => {
    if (needleT === null || !passes.length) return null;
    const i = Math.max(0, Math.min(passes.length - 1, Math.floor(needleT)));
    if (!passes[i]) return null;
    const f = needleT >= passes.length ? 1 : Math.max(0, needleT - i);
    const path = pathOf(passes[i]);
    const j = Math.min(path.length - 1, Math.round(f * (path.length - 1))), j0 = Math.max(0, j - 1), j1 = Math.min(path.length - 1, j0 + 1);
    return { at: path[j], heading: Math.atan2(path[j1][1] - path[j0][1], path[j1][0] - path[j0][0]) };
  })();
  return (
    <group>
      {tendon && <TendonBase approach={approach} onPick={onPick} />}
      {!circle && !tendon && e > 0 && <mesh geometry={woundGeo} position={[0, 0, -6.5]}><meshStandardMaterial color="#4a0f1a" roughness={0.5} /></mesh>}
      {!circle && !tendon && <>
        <Line points={[[-WOUND_HALF, e, Z + 0.2], [WOUND_HALF, e, Z + 0.2]]} color="#5a1a1a" lineWidth={2} />
        <Line points={[[-WOUND_HALF, -e, Z + 0.2], [WOUND_HALF, -e, Z + 0.2]]} color="#5a1a1a" lineWidth={2} />
      </>}
      {circle && <Line points={Array.from({ length: 65 }, (_, i) => [Math.cos((i / 64) * Math.PI * 2) * 8, Math.sin((i / 64) * Math.PI * 2) * 8, Z + 0.2] as [number, number, number])} color="#5a1a1a" lineWidth={1.6} dashed dashSize={1} gapSize={0.7} />}
      {showCompare && reference && reference.map((p, i) => <Line key={`r${i}`} points={needlePath(p).map((q) => [q.x, q.y, top + 0.2 + q.z * DEPTH_VIS] as [number, number, number])} color="#e6c56a" lineWidth={2} dashed dashSize={1.2} gapSize={0.8} />)}
      {passes.map((p, i) => (
        <group key={i}>
          <Thread points={pathOf(p)} />
          <mesh position={surf(p.entry)} castShadow><sphereGeometry args={[0.8, 24, 24]} /><meshPhysicalMaterial color="#15306a" roughness={0.2} clearcoat={1} clearcoatRoughness={0.1} /></mesh>
          <mesh position={surf(p.exit)} castShadow><sphereGeometry args={[0.8, 24, 24]} /><meshPhysicalMaterial color="#00C2D1" roughness={0.2} clearcoat={1} clearcoatRoughness={0.1} /></mesh>
          {loops.includes(i) && <mesh position={surf(p.exit)}><torusGeometry args={[1.5, 0.14, 8, 24]} /><meshStandardMaterial color="#C9A227" emissive="#C9A227" emissiveIntensity={0.4} /></mesh>}
        </group>
      ))}
      {pending && <mesh position={surf(pending)}><sphereGeometry args={[0.9, 16, 16]} /><meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.3} /></mesh>}
      {needle && <Needle at={needle.at} heading={needle.heading} />}
    </group>
  );
}
