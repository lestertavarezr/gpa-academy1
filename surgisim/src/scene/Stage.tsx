'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import type { PointLight } from 'three';
import { useSim, visibleView } from '../ui/store';
import { CameraRig } from './CameraRig';
import { Controls } from './Controls';
import { External } from './External';
import { GuideLines } from './GuideLines';
import { Laparoscopic } from './Laparoscopic';
import { OverlayDriver } from './overlay';
import { scenes } from './registry';

const nothing: string[] = [];

/** The only light inside the abdomen comes from the scope. */
function HeadLight() {
  const light = useRef<PointLight>(null);
  const camera = useThree((s) => s.camera);
  useFrame(() => light.current?.position.copy(camera.position).add({ x: 0.6, y: 0.8, z: 0 }));
  return <pointLight ref={light} intensity={55} decay={1.7} />;
}

export default function Stage({ sceneId }: { sceneId: string }) {
  const scene = scenes[sceneId];
  const view = useSim(visibleView);
  const done = useSim((s) => s.view?.done) ?? nothing;
  const World = view === 'external' ? External : Laparoscopic;
  return (
    <>
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.1, far: 60, position: [0, 0, 7] }}
        fallback={<p className="p-6 text-white">Este dispositivo no puede mostrar gráficos 3D (WebGL).</p>}
      >
        <color attach="background" args={[view === 'external' ? '#0f2a2e' : '#240f0d']} />
        <ambientLight intensity={view === 'external' ? 1 : 0.55} />
        <HeadLight />
        <World scene={scene} done={done} />
        <GuideLines scene={scene} />
        <CameraRig />
        <OverlayDriver />
      </Canvas>
      <Controls scene={scene} />
    </>
  );
}
