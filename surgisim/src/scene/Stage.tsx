'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Object3D, PMREMGenerator, type SpotLight } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useSim, visibleView } from '../ui/store';
import { CameraRig } from './CameraRig';
import { Controls, Labels } from './Controls';
import { GuideLines } from './GuideLines';
import { ActiveInstrument } from './Instruments';
import { HeldTool } from './OperatingTools';
import { OverlayDriver } from './overlay';
import { offeredScene, scenes, type View } from './registry';
import { worlds } from './worlds';

const nothing: string[] = [];

/** Lamp at the scope, slightly to one side so that structures cast shadows. */
function HeadLight() {
  const light = useRef<SpotLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    if (!light.current) return;
    light.current.position.set(-1.3, 2.1, 0).applyQuaternion(camera.quaternion).add(camera.position);
    camera.getWorldDirection(target.position).multiplyScalar(6).add(camera.position);
  });
  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={light}
        target={target}
        intensity={105}
        decay={1.8}
        angle={0.75}
        penumbra={0.8}
        color="#fff4e8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-normalBias={0.03}
        shadow-bias={-0.0004}
        shadow-radius={5}
      />
    </>
  );
}

/** Soft surroundings for reflections on moist tissue and steel. */
function Ambience({ intensity }: { intensity: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const map = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = map.texture;
    return () => {
      scene.environment = null;
      map.dispose();
      generator.dispose();
    };
  }, [gl, scene]);
  useEffect(() => void (scene.environmentIntensity = intensity), [scene, intensity]);
  return null;
}

/** The view whose models may be built: one paint behind, so the panel never waits for them. */
function useBuiltView(view: View): View {
  const [built, setBuilt] = useState(view);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setBuilt(view));
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [view]);
  return built;
}

export default function Stage({ sceneId }: { sceneId: string }) {
  const scene = scenes[sceneId];
  const view = useSim(visibleView);
  const done = useSim((s) => s.view?.done) ?? nothing;
  const detailed = useSim((s) => s.detailed);
  const sharpest = window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
  const built = useBuiltView(view);
  const World = worlds[sceneId][view];
  const hidden = useSim((s) => s.definition?.hidden) ?? nothing;
  const offered = useMemo(() => offeredScene(scene, hidden), [scene, hidden]);
  return (
    <>
      <Canvas
        // Shadows and antialiasing are fixed when the context is created.
        key={String(detailed)}
        frameloop="demand"
        shadows={detailed}
        gl={{ antialias: detailed }}
        dpr={detailed ? [1, sharpest] : 0.75}
        camera={{ fov: 45, near: 0.1, far: 60, position: [0, 0, 7] }}
        fallback={<p className="p-6 text-white">Este dispositivo no puede mostrar gráficos 3D (WebGL).</p>}
      >
        <color attach="background" args={[view === 'external' ? '#13263c' : '#240f0d']} />
        {/* Reflections take over a second to prepare without a GPU. */}
        {detailed ? (
          <Ambience intensity={view === 'external' ? 0.45 : 0.24} />
        ) : (
          <hemisphereLight args={view === 'external' ? ['#ffffff', '#9fb0bd', 2.2] : ['#fff6ee', '#a8745f', 1.1]} />
        )}
        <HeadLight />
        {built === view && <World scene={scene} done={done} hidden={hidden} />}
        <GuideLines scene={offered} />
        <ActiveInstrument scene={scene} />
        <HeldTool scene={offered} />
        <CameraRig />
        <OverlayDriver />
      </Canvas>
      <Labels scene={scene} />
      <Controls scene={offered} />
    </>
  );
}
