'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CatmullRomCurve3, Group, Plane, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { useSim, visibleView } from '../ui/store';
import { guidePoints, pointAt } from './geometry';
import { pointerPosition } from './overlay';
import type { SceneData, Vec3 } from './registry';

type Kind = 'grasper' | 'hook' | 'clipper';

const Steel = () => <meshStandardMaterial color="#cfd6d9" metalness={0.85} roughness={0.28} />;

const hook = new CatmullRomCurve3([
  new Vector3(0, 0.34, 0),
  new Vector3(0, 0.1, 0),
  new Vector3(0.02, 0.01, 0),
  new Vector3(0.1, 0, 0),
  new Vector3(0.13, 0.06, 0),
]);

/** Laparoscopic instrument with its tip at the origin, pointing back along +Y. */
function Model({ kind }: { kind: Kind }) {
  return (
    <group>
      {kind === 'hook' ? (
        <mesh castShadow>
          <tubeGeometry args={[hook, 32, 0.024, 10]} />
          <Steel />
        </mesh>
      ) : (
        [-1, 1].map((side) => (
          <mesh
            key={side}
            castShadow
            position={[side * 0.045, 0.2, 0]}
            rotation={[0, 0, side * (kind === 'clipper' ? -0.16 : -0.1)]}
          >
            <capsuleGeometry args={[kind === 'clipper' ? 0.026 : 0.034, 0.34, 6, 12]} />
            <Steel />
          </mesh>
        ))
      )}
      <mesh castShadow position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.078, 0.058, 0.18, 24]} />
        <Steel />
      </mesh>
      <mesh castShadow position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.084, 0.084, 0.16, 24]} />
        <meshStandardMaterial color={kind === 'grasper' ? '#2b7f88' : '#d8dde0'} roughness={0.45} />
      </mesh>
      <mesh castShadow position={[0, 5.2, 0]}>
        <cylinderGeometry args={[0.078, 0.078, 9, 24]} />
        <meshPhysicalMaterial color="#15191b" roughness={0.42} clearcoat={0.4} />
      </mesh>
    </group>
  );
}

const aim = (from: Vec3) => new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...from).normalize());

export function Grasper({ tip, from }: { tip: Vec3; from: Vec3 }) {
  const quaternion = useMemo(() => aim(from), [from]);
  return (
    <group position={tip} quaternion={quaternion}>
      <Model kind="grasper" />
    </group>
  );
}

const REST = new Vector3(2.1, 1.5, 1.1);
const FROM: Vec3 = [1, 0.62, 0.75];

/** The working instrument: follows the pointer, or the guide being traced. */
export function ActiveInstrument({ scene }: { scene: SceneData }) {
  const tool = useSim((s) => s.tool);
  const active = useSim((s) => !s.anatomy && s.view?.status === 'in_progress' && visibleView(s) === 'laparoscopic');
  const { camera, size, invalidate } = useThree();
  const group = useRef<Group>(null);
  const goal = useRef(REST.clone());
  const quaternion = useMemo(() => aim(FROM), []);
  const shown = active && (tool === 'cut' || tool === 'clip' || tool === 'retract');

  useEffect(() => {
    if (!shown) return;
    const ray = new Raycaster();
    const plane = new Plane(new Vector3(0, 0, 1), -0.62);
    const move = (e: PointerEvent) => {
      const p = pointerPosition(e);
      if (p.x < 0 || p.y < 0 || p.x > size.width || p.y > size.height) return;
      ray.setFromCamera(new Vector2((p.x / size.width) * 2 - 1, 1 - (p.y / size.height) * 2), camera);
      if (ray.ray.intersectPlane(plane, goal.current)) invalidate();
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, [shown, camera, size, invalidate]);

  useFrame(() => {
    const { traces } = useSim.getState();
    const id = Object.keys(traces).find((g) => traces[g].progress > 0);
    const guide = id && scene.guides.find((g) => g.id === id);
    const tip = guide ? pointAt(guidePoints(scene, guide), traces[id].progress) : goal.current;
    group.current?.position.copy(tip);
  });

  if (!shown) return null;
  return (
    <group ref={group} position={REST} quaternion={quaternion}>
      <Model kind={tool === 'cut' ? 'hook' : tool === 'clip' ? 'clipper' : 'grasper'} />
    </group>
  );
}
