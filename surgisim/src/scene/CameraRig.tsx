'use client';

import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { useSim, visibleView } from '../ui/store';
import type { View } from './registry';

/** `tilt`: how far the view leans back from the feet, in radians. `width`: scene units that must fit across the screen, so phones step back. */
const SHOTS: Record<View, { target: Vector3; distance: number; width: number; tilt: number }> = {
  laparoscopic: { target: new Vector3(0.1, 0.35, 0), distance: 6.2, width: 6.4, tilt: 0 },
  external: { target: new Vector3(0.45, 0.55, -0.2), distance: 7.2, width: 7.8, tilt: 0.42 },
};
const FOV = 45;

/** A 30° scope looks 30° away from its shaft; rolling it swings the view around. */
const SCOPE = { tip: new Vector3(0.1, -1.5, 4.6), angle: MathUtils.degToRad(30), fov: 62 };

export function CameraRig() {
  const view = useSim(visibleView);
  const scope = useSim((s) => s.camera === 'scope') && view === 'laparoscopic';
  const roll = useSim((s) => s.roll);
  const command = useSim((s) => s.command);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const aspect = size.width / size.height;
  const advance = useRef(0);

  const home = () => {
    const shot = SHOTS[view];
    const fit = shot.width / 2 / (Math.tan(MathUtils.degToRad(FOV / 2)) * aspect);
    const distance = Math.max(shot.distance, fit);
    camera.position
      .copy(shot.target)
      .add(new Vector3(0, -Math.sin(shot.tilt) * distance, Math.cos(shot.tilt) * distance));
    camera.up.set(0, 1, 0);
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    camera.lookAt(shot.target);
    controls.current?.target.copy(shot.target);
    controls.current?.update();
    invalidate();
  };

  const aimScope = () => {
    const sight = SHOTS.laparoscopic.target.clone().sub(SCOPE.tip).normalize();
    // The shaft lies 30° from the sight line that looks at the target with no roll.
    const side = new Vector3().crossVectors(sight, new Vector3(0, 1, 0)).normalize();
    const shaft = sight.clone().applyAxisAngle(side, -SCOPE.angle);
    const looking = sight.clone().applyAxisAngle(shaft, MathUtils.degToRad(roll));
    camera.position.copy(SCOPE.tip).addScaledVector(shaft, advance.current);
    // The camera head stays level while the light cable turns.
    camera.up.set(0, 1, 0);
    camera.fov = SCOPE.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(camera.position.clone().add(looking));
    invalidate();
  };

  useEffect(() => {
    advance.current = 0;
    if (!scope) home();
  }, [view, scope, aspect]);

  useEffect(() => {
    if (scope) aimScope();
  }, [scope, roll, aspect]);

  useEffect(() => {
    if (!command) return;
    const { name } = command;
    if (scope) {
      if (name === 'in' || name === 'out') {
        advance.current = MathUtils.clamp(advance.current + (name === 'in' ? 0.3 : -0.3), -0.6, 1.8);
      }
      if (name === 'reset') advance.current = 0;
      return aimScope();
    }
    if (name === 'reset') return home();
    const target = controls.current?.target;
    if (!target) return;
    const s = new Spherical().setFromVector3(camera.position.clone().sub(target));
    if (name === 'left') s.theta = Math.max(-1.1, s.theta - 0.2);
    if (name === 'right') s.theta = Math.min(1.1, s.theta + 0.2);
    if (name === 'up') s.phi = Math.max(0.7, s.phi - 0.2);
    if (name === 'down') s.phi = Math.min(2.4, s.phi + 0.2);
    if (name === 'in') s.radius = Math.max(3, s.radius * 0.85);
    if (name === 'out') s.radius = Math.min(16, s.radius / 0.85);
    camera.position.setFromSpherical(s).add(target);
    controls.current?.update();
    invalidate();
  }, [command]);

  return (
    <OrbitControls
      ref={controls}
      domElement={gl.domElement}
      enabled={!scope}
      enablePan={false}
      enableDamping={false}
      minDistance={3}
      maxDistance={16}
      minAzimuthAngle={-1.1}
      maxAzimuthAngle={1.1}
      minPolarAngle={0.7}
      maxPolarAngle={2.4}
    />
  );
}
