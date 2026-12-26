'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CatmullRomCurve3,
  LatheGeometry,
  Object3D,
  Plane,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three';
import { helpTarget, useSim, visibleView } from '../ui/store';
import { pointerPosition } from './overlay';
import type { SceneData } from './registry';

const UP = new Vector3(0, 1, 0);
const Steel = () => <meshStandardMaterial color="#cdd5d8" metalness={0.88} roughness={0.26} />;
const Graphite = () => <meshPhysicalMaterial color="#1b2124" roughness={0.45} clearcoat={0.35} />;
const Accent = () => <meshPhysicalMaterial color="#e0a23a" roughness={0.4} clearcoat={0.4} />;

const lathe = (profile: [number, number][]) =>
  new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    40,
  );
const housing = lathe([
  [0.0, 0.18],
  [0.12, 0.18],
  [0.15, 0.22],
  [0.16, 0.3],
  [0.23, 0.36],
  [0.25, 0.42],
  [0.25, 0.66],
  [0.235, 0.7],
  [0.17, 0.72],
]);
const lid = lathe([
  [0.245, 0.68],
  [0.27, 0.7],
  [0.27, 0.77],
  [0.25, 0.8],
  [0.19, 0.81],
  [0.12, 0.78],
  [0.07, 0.72],
]);
const cannula = lathe([
  [0.1, -0.7],
  [0.115, -0.68],
  [0.115, 0.2],
]);

/** Port with its seal and gas tap; the cannula goes through the wall at the origin. */
export function TrocarBody() {
  return (
    <group>
      <mesh castShadow receiveShadow geometry={cannula}>
        <meshPhysicalMaterial color="#dfe9ec" roughness={0.25} clearcoat={0.6} />
      </mesh>
      {[0.02, 0.07, 0.12].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
          <torusGeometry args={[0.118, 0.012, 8, 32]} />
          <meshStandardMaterial color="#c4d2d6" roughness={0.35} />
        </mesh>
      ))}
      <mesh castShadow receiveShadow geometry={housing}>
        <Graphite />
      </mesh>
      <mesh castShadow receiveShadow geometry={lid}>
        <Accent />
      </mesh>
      <mesh position={[0, 0.735, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.02, 32]} />
        <meshStandardMaterial color="#0c0f10" roughness={0.9} />
      </mesh>
      <group position={[0.24, 0.5, 0]}>
        <mesh castShadow position={[0.08, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, 0.2, 16]} />
          <meshStandardMaterial color="#e6ecee" roughness={0.35} />
        </mesh>
        <mesh castShadow position={[0.19, 0.02, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.13, 20]} />
          <Accent />
        </mesh>
        <mesh castShadow position={[0.19, 0.1, 0.05]} rotation={[0.2, 0, 0]}>
          <boxGeometry args={[0.05, 0.03, 0.18]} />
          <Accent />
        </mesh>
      </group>
    </group>
  );
}

const cable = new CatmullRomCurve3(
  [
    [0, 0, 0],
    [0.25, 0.05, 0],
    [0.55, 0.3, 0.1],
    [0.75, 0.9, 0.2],
    [0.7, 1.8, 0.2],
  ].map((p) => new Vector3(...p)),
);

function Shaft({ length, radius, dark = false }: { length: number; radius: number; dark?: boolean }) {
  return (
    <mesh castShadow position={[0, length / 2, 0]}>
      <cylinderGeometry args={[radius, radius, length, 20]} />
      {dark ? <Graphite /> : <Steel />}
    </mesh>
  );
}

function Scope() {
  return (
    <group>
      <Shaft length={2.5} radius={0.075} />
      <mesh castShadow position={[0, 2.55, 0]}>
        <cylinderGeometry args={[0.13, 0.09, 0.26, 28]} />
        <Steel />
      </mesh>
      <group position={[0.1, 2.5, 0]}>
        <mesh castShadow position={[0.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.045, 0.045, 0.22, 16]} />
          <Steel />
        </mesh>
        <mesh castShadow position={[0.2, 0, 0]}>
          <tubeGeometry args={[cable, 40, 0.045, 10]} />
          <meshStandardMaterial color="#8d9a9e" roughness={0.6} />
        </mesh>
      </group>
      <mesh castShadow position={[0, 2.78, 0]}>
        <cylinderGeometry args={[0.18, 0.15, 0.24, 28]} />
        <Accent />
      </mesh>
      <mesh castShadow position={[0, 3.18, 0]}>
        <capsuleGeometry args={[0.17, 0.42, 8, 24]} />
        <Graphite />
      </mesh>
    </group>
  );
}

function HandTool({ tip }: { tip: 'jaws' | 'blunt' }) {
  return (
    <group>
      {tip === 'jaws' ? (
        [-1, 1].map((s) => (
          <mesh key={s} castShadow position={[s * 0.035, 0.12, 0]} rotation={[0, 0, s * -0.16]}>
            <capsuleGeometry args={[0.024, 0.22, 6, 10]} />
            <Steel />
          </mesh>
        ))
      ) : (
        <mesh castShadow position={[0, 0.12, 0]}>
          <capsuleGeometry args={[0.04, 0.2, 6, 12]} />
          <Steel />
        </mesh>
      )}
      <group position={[0, 0.24, 0]}>
        <Shaft length={2.2} radius={0.06} dark />
      </group>
      <mesh castShadow position={[0, 2.5, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.14, 14]} />
        <Accent />
      </mesh>
      <mesh castShadow position={[0.03, 2.74, 0]} rotation={[0, 0, -0.12]}>
        <capsuleGeometry args={[0.085, 0.3, 8, 16]} />
        <Graphite />
      </mesh>
      {[
        [-0.16, 3.1, 0.45],
        [0.26, 3.02, -0.55],
      ].map(([x, y, tilt]) => (
        <group key={x} position={[x, y, 0]} rotation={[0, 0, tilt]}>
          <mesh castShadow scale={[0.8, 1.15, 1]}>
            <torusGeometry args={[0.15, 0.04, 12, 32]} />
            <Graphite />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bag() {
  return (
    <group>
      <Shaft length={2.4} radius={0.09} />
      <mesh castShadow position={[0, 0.02, 0]} scale={[1, 1.25, 0.6]}>
        <sphereGeometry args={[0.24, 24, 18]} />
        <meshPhysicalMaterial color="#d8e6ea" transparent opacity={0.72} roughness={0.2} clearcoat={0.8} />
      </mesh>
      <mesh castShadow position={[0, 2.6, 0]}>
        <torusGeometry args={[0.18, 0.04, 12, 32]} />
        <Accent />
      </mesh>
    </group>
  );
}

function Clips() {
  return (
    <group position={[0, 1.5, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.7, 1.5, 0.12]} />
        <meshStandardMaterial color="#e8eef0" roughness={0.4} />
      </mesh>
      {[-0.5, -0.25, 0, 0.25, 0.5].map((y) => (
        <mesh key={y} position={[0, y, 0.09]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.13, 0.03, 10, 20, Math.PI]} />
          <Steel />
        </mesh>
      ))}
    </group>
  );
}

/** An instrument by its content id: tip at the origin, handle along +Y. */
export function Tool({ id }: { id: string }) {
  if (id.includes('scope')) return <Scope />;
  if (id.includes('bag')) return <Bag />;
  if (id === 'wrong-clips') return <Clips />;
  if (id === 'trocar') {
    return (
      <group position={[0, 0.7, 0]} scale={1.2}>
        <TrocarBody />
      </group>
    );
  }
  return <HandTool tip={id === 'hook' ? 'blunt' : 'jaws'} />;
}

const REST = new Vector3(1.1, -1.4, 1.9);
const LEAN = new Vector3(0.42, 0.62, 0.66).normalize();
const DASHES = 16;

/** The instrument picked from the tray, following the pointer. In guided mode a dashed path leads to its place. */
export function HeldTool({ scene }: { scene: SceneData }) {
  const held = useSim((s) => (s.tool === 'instruments' && !s.anatomy && visibleView(s) === 'external' ? s.held : null));
  const target = useSim((s) =>
    s.view?.prompt?.kind === 'action' && s.view.prompt.help?.instrument === s.held ? helpTarget(s) : undefined,
  );
  const port = scene.ports.find((p) => p.id === target);
  const { camera, size, invalidate } = useThree();
  const group = useRef<Group>(null);
  const dashes = useRef<InstancedMesh>(null);
  const head = useRef<Mesh>(null);
  const goal = useRef(REST.clone());
  const lean = useMemo(() => new Quaternion().setFromUnitVectors(UP, LEAN), []);

  useEffect(() => {
    if (!held) return;
    goal.current.copy(REST);
    invalidate();
    const ray = new Raycaster();
    const plane = new Plane(new Vector3(0, 0, 1), -1.3);
    const move = (e: PointerEvent) => {
      const p = pointerPosition(e);
      if (p.x < 0 || p.y < 0 || p.x > size.width || p.y > size.height) return;
      ray.setFromCamera(new Vector2((p.x / size.width) * 2 - 1, 1 - (p.y / size.height) * 2), camera);
      if (ray.ray.intersectPlane(plane, goal.current)) invalidate();
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, [held, camera, size, invalidate]);

  useFrame(() => {
    group.current?.position.copy(goal.current);
    if (!dashes.current || !head.current || !port) return;
    const end = new Vector3(...port.position).add(new Vector3(0, 0, 0.35));
    const path = end.clone().sub(goal.current);
    const o = new Object3D();
    o.quaternion.setFromUnitVectors(UP, path.clone().normalize());
    for (let i = 0; i < DASHES; i++) {
      o.position.copy(goal.current).addScaledVector(path, (i + 0.5) / (DASHES + 1));
      o.scale.set(1, (path.length() / DASHES) * 0.55, 1);
      o.updateMatrix();
      dashes.current.setMatrixAt(i, o.matrix);
    }
    dashes.current.instanceMatrix.needsUpdate = true;
    head.current.position.copy(end);
    head.current.quaternion.copy(o.quaternion);
  });

  if (!held) return null;
  return (
    <>
      <group ref={group} quaternion={lean} scale={0.85}>
        <Tool id={held} />
      </group>
      {port && (
        <>
          <instancedMesh ref={dashes} args={[undefined, undefined, DASHES]} frustumCulled={false} renderOrder={4}>
            <cylinderGeometry args={[0.022, 0.022, 1, 8]} />
            <meshBasicMaterial color="#ffd45c" depthTest={false} transparent />
          </instancedMesh>
          <mesh ref={head} renderOrder={4}>
            <coneGeometry args={[0.09, 0.2, 20]} />
            <meshBasicMaterial color="#ffd45c" depthTest={false} transparent />
          </mesh>
        </>
      )}
    </>
  );
}
