'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Camera, Vector3 } from 'three';
import type { Point } from '../engine/trace';

/**
 * Real DOM controls pinned to 3D points. They live in the normal React tree, next
 * to the canvas, so touch, keyboard and screen readers work as on any page.
 */

interface Screen {
  camera: Camera;
  canvas: HTMLCanvasElement;
  size: { width: number; height: number };
  invalidate: () => void;
}
let screen: Screen | null = null;
const anchors = new Map<HTMLElement, Vector3>();

/** Position in pixels from the canvas corner. */
export function toScreen(v: Vector3): Point {
  if (!screen) return { x: -999, y: -999 };
  const p = v.clone().project(screen.camera);
  return { x: ((p.x + 1) / 2) * screen.size.width, y: ((1 - p.y) / 2) * screen.size.height };
}

export function pointerPosition(e: { clientX: number; clientY: number }): Point {
  if (!screen) return { x: -999, y: -999 };
  const box = screen.canvas.getBoundingClientRect();
  return { x: e.clientX - box.left, y: e.clientY - box.top };
}

/** Inside the canvas: moves the pinned controls whenever a frame is drawn. */
export function OverlayDriver() {
  const { camera, gl, size, invalidate } = useThree();
  useLayoutEffect(() => {
    screen = { camera, canvas: gl.domElement, size, invalidate };
    invalidate();
    return () => void (screen = null);
  }, [camera, gl, size, invalidate]);
  useFrame(() => {
    camera.updateMatrixWorld();
    for (const [element, position] of anchors) {
      const { x, y } = toScreen(position);
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      // Labels near the right edge open to the left.
      element.dataset.flip = String(x > size.width * 0.72);
    }
  });
  return null;
}

export function Pinned({ position, children }: { position: Vector3; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current!;
    anchors.set(element, position);
    screen?.invalidate();
    return () => void anchors.delete(element);
  }, [position]);
  return (
    <div ref={ref} className="absolute top-0 left-0" style={{ transform: 'translate(-999px, -999px)' }}>
      {children}
    </div>
  );
}
