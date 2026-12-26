'use client';

import type { ThreeEvent } from '@react-three/fiber';
import { useMemo, type ReactNode } from 'react';
import { BackSide, DoubleSide, LatheGeometry, Quaternion, Shape, SphereGeometry, SplineCurve, Vector2, Vector3 } from 'three';
import { useSim } from '../ui/store';
import { curveOf, stretch } from './geometry';
import type { SceneData } from './registry';

const COLORS: Record<string, string> = {
  liver: '#8a3b2e',
  gallbladder: '#6f9a62',
  'cystic-duct': '#8fae5c',
  'main-bile-duct': '#a9b653',
  'cystic-artery': '#d23b34',
  'right-hepatic-artery': '#bf2f2b',
};

/** Hides with its layer and answers clicks in anatomy mode. */
function Structure({ scene, id, children }: { scene: SceneData; id: string; children: ReactNode }) {
  const layer = scene.structures.find((s) => s.id === id)!.layer;
  const hidden = useSim((s) => s.anatomy && s.hiddenLayers.includes(layer));
  if (hidden) return null;
  return (
    <group
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const { anatomy, set } = useSim.getState();
        if (!anatomy || e.delta > 4) return;
        e.stopPropagation();
        set({ selected: id });
      }}
    >
      {children}
    </group>
  );
}

function Tissue({ id }: { id: string }) {
  const selected = useSim((s) => s.anatomy && s.selected === id);
  return (
    <meshPhysicalMaterial
      color={COLORS[id]}
      roughness={0.45}
      clearcoat={0.5}
      clearcoatRoughness={0.35}
      emissive={selected ? '#2f8f96' : '#000000'}
      emissiveIntensity={0.7}
    />
  );
}

function Vessel({ scene, id, cutAt }: { scene: SceneData; id: string; cutAt?: number }) {
  const tube = scene.tubes[id];
  const parts = useMemo(() => {
    const curve = curveOf(tube);
    return cutAt === undefined
      ? [curve]
      : [stretch(curve, 0, cutAt - 0.05), stretch(curve, cutAt + 0.05, 1)];
  }, [tube, cutAt]);
  return (
    <Structure scene={scene} id={id}>
      {parts.map((curve, i) => (
        <mesh key={`${parts.length}-${i}`}>
          <tubeGeometry args={[curve, 48, tube.radius, 14]} />
          <Tissue id={id} />
        </mesh>
      ))}
    </Structure>
  );
}

function Clip({ scene, marker }: { scene: SceneData; marker: string }) {
  const m = scene.markers.find((x) => x.id === marker)!;
  const tube = scene.tubes[m.tube];
  const { position, quaternion } = useMemo(() => {
    const curve = curveOf(tube);
    return {
      position: curve.getPointAt(m.at),
      quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), curve.getTangentAt(m.at)),
    };
  }, [tube, m.at]);
  return (
    <mesh position={position} quaternion={quaternion}>
      <torusGeometry args={[tube.radius + 0.02, 0.035, 10, 24]} />
      <meshStandardMaterial color="#dfe6e8" metalness={0.75} roughness={0.25} />
    </mesh>
  );
}

function Gallbladder({ scene, freed }: { scene: SceneData; freed: boolean }) {
  const geometry = useMemo(() => {
    const profile = [
      [0, 0], [0.12, 0.02], [0.2, 0.25], [0.36, 0.6], [0.55, 1.1], [0.66, 1.7], [0.62, 2.2], [0.42, 2.6], [0.18, 2.78], [0, 2.82],
    ].map(([x, y]) => new Vector2(x, y));
    return new LatheGeometry(new SplineCurve(profile).getPoints(60), 48);
  }, []);
  const quaternion = useMemo(
    () => new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-1.45, 2, 0.05).normalize()),
    [],
  );
  return (
    <Structure scene={scene} id="gallbladder">
      <mesh geometry={geometry} position={freed ? [-0.95, -0.5, 0.75] : [-0.6, -0.22, 0.24]} quaternion={quaternion}>
        <Tissue id="gallbladder" />
      </mesh>
    </Structure>
  );
}

function Liver({ scene }: { scene: SceneData }) {
  const geometry = useMemo(() => {
    const g = new SphereGeometry(1, 64, 48);
    const p = g.attributes.position;
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const bump = 1 + 0.05 * Math.sin(v.x * 4 + 1) * Math.cos(v.y * 3) + 0.03 * Math.sin(v.z * 6 + v.x * 3);
      // Flatter underside with a thin front edge.
      p.setXYZ(i, v.x * bump, (v.y < 0 ? v.y * 0.55 : v.y) * bump, v.z * bump);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <Structure scene={scene} id="liver">
      <mesh geometry={geometry} position={[-0.7, 2.55, -1.15]} rotation={[0.1, 0, -0.12]} scale={[4.1, 1.75, 1.55]}>
        <Tissue id="liver" />
      </mesh>
    </Structure>
  );
}

function Peritoneum({ scene }: { scene: SceneData }) {
  const anatomy = useSim((s) => s.anatomy);
  const shape = useMemo(() => {
    const s = new Shape();
    s.moveTo(-0.85, -0.55);
    s.bezierCurveTo(-0.3, -1.05, 1, -1.3, 1.75, -1.15);
    s.bezierCurveTo(1.9, -0.3, 1.8, 0.7, 1.55, 1.25);
    s.bezierCurveTo(0.7, 1.35, -0.3, 1.2, -0.95, 0.95);
    s.closePath();
    return s;
  }, []);
  return (
    <Structure scene={scene} id="peritoneum">
      <mesh position={[0, 0, 0.5]}>
        <shapeGeometry args={[shape, 24]} />
        <meshPhysicalMaterial
          color="#e8c179"
          transparent
          opacity={anatomy ? 0.45 : 0.82}
          roughness={0.4}
          clearcoat={0.4}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </Structure>
  );
}

export function Laparoscopic({ scene, done }: { scene: SceneData; done: string[] }) {
  const cut = (guide: string) => done.includes(`cut:${guide}`);
  const cutAt = (guide: string) => {
    const path = scene.guides.find((g) => g.id === guide)!.path;
    return cut(guide) && 'at' in path ? path.at : undefined;
  };
  return (
    <>
      <mesh scale={[9, 8, 9]}>
        <sphereGeometry args={[1, 32, 24]} />
        <meshStandardMaterial color="#6d2f2a" roughness={0.9} side={BackSide} />
      </mesh>
      <Liver scene={scene} />
      <Gallbladder scene={scene} freed={cut('liver-bed-line')} />
      <Vessel scene={scene} id="main-bile-duct" cutAt={cutAt('main-bile-duct-line')} />
      <Vessel scene={scene} id="right-hepatic-artery" />
      <Vessel scene={scene} id="cystic-duct" cutAt={cutAt('cystic-duct-line')} />
      <Vessel scene={scene} id="cystic-artery" cutAt={cutAt('cystic-artery-line')} />
      {!cut('peritoneum-line') && <Peritoneum scene={scene} />}
      {done
        .filter((d) => d.startsWith('clip:'))
        .map((d) => (
          <Clip key={d} scene={scene} marker={d.slice('clip:'.length)} />
        ))}
    </>
  );
}
