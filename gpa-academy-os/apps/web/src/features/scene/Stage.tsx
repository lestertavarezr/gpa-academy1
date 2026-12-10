import { Component, Suspense, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { makeSkinMaps, skinHeight } from './skinTextures';

export type Quality = 'reduced' | 'balanced' | 'high';

let webglProbe: boolean | null = null;
/** Se sondea una sola vez: crear un contexto WebGL en cada render agotaba los contextos del navegador. */
export function webglAvailable(): boolean {
  if (webglProbe !== null) return webglProbe;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webglProbe = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { webglProbe = false; }
  return webglProbe;
}

/** Fronteras de error: si WebGL falla, el plano 2D sigue activo. */
export class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode; onError?: (e: Error) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: Error, _i: ErrorInfo) { this.props.onError?.(e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/**
 * Mide los fotogramas por segundo y ajusta el nivel de calidad.
 * - Empieza en "balanced".
 * - Sube a "high" solo si se sostienen unos 45 fps durante unos segundos.
 * - Baja a "reduced" (sin oclusión, bloom ni sobremuestreo) por debajo de unos 22 fps.
 */
function QualityGovernor({ quality, setQuality, locked }: { quality: Quality; setQuality: (q: Quality) => void; locked: boolean }) {
  const acc = useRef({ t: 0, frames: 0, goodWindows: 0, badWindows: 0 });
  useFrame((_, dt) => {
    if (locked) return;
    const a = acc.current;
    a.t += dt; a.frames++;
    if (a.t < 1) return;
    const fps = a.frames / a.t;
    a.t = 0; a.frames = 0;
    a.goodWindows = fps >= 45 ? a.goodWindows + 1 : 0;
    a.badWindows = fps < 22 ? a.badWindows + 1 : 0;
    if (quality !== 'high' && a.goodWindows >= 4) { setQuality('high'); a.goodWindows = 0; }
    else if (quality !== 'reduced' && a.badWindows >= 2) { setQuality('reduced'); a.badWindows = 0; }
    else if (quality === 'high' && fps < 30) { setQuality('balanced'); }
  });
  return null;
}

export function SkinPlane({ size = 48, split, onPick, offsetFor }: { size?: number; split?: { gap: number }; onPick?: (p: { x: number; y: number }) => void; offsetFor?: (side: 1 | -1) => number }) {
  const [narrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  const maps = useMemo(() => makeSkinMaps(narrow ? 1024 : 2048), [narrow]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({
    map: maps.color, roughnessMap: maps.rough, normalMap: maps.normal, normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 1, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.5, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffc9b0'), side: THREE.DoubleSide,
  }), [maps]);
  useEffect(() => { const r = size / 12; [maps.color, maps.rough, maps.normal].forEach((t) => t.repeat.set(r, r)); }, [maps, size]);

  const mk = (y0: number, y1: number, shiftY: number) => {
    const g = new THREE.PlaneGeometry(size, y1 - y0, 128, Math.max(8, Math.round(128 * ((y1 - y0) / size))));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i) + (y0 + y1) / 2;
      pos.setXYZ(i, px, py + shiftY, skinHeight(px, py));
    }
    g.computeVertexNormals();
    return g;
  };
  const gap = split?.gap ?? 0;
  const half = size / 2;
  const geos = useMemo(() => (split ? [mk(gap / 2, half, 0), mk(-half, -gap / 2, 0)] : [mk(-half, half, 0)]), [size, gap, split ? 1 : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!onPick || e.delta > 4) return;
    e.stopPropagation();
    const p = e.object.worldToLocal(e.point.clone());
    onPick({ x: p.x, y: p.y });
  };
  return (
    <group>
      {geos.map((g, i) => {
        const side: 1 | -1 = split && i === 1 ? -1 : 1;
        const shift = offsetFor ? offsetFor(side) : 0;
        return <mesh key={i} geometry={g} material={mat} position={[0, shift, 0]} userData={{ shift }} onClick={click} receiveShadow />;
      })}
    </group>
  );
}

export interface StageProps {
  children?: ReactNode;
  size?: number;
  target?: [number, number];
  distance?: number;
  skin?: ReactNode;
  onPick?: (p: { x: number; y: number }) => void;
  split?: { gap: number };
  offsetFor?: (side: 1 | -1) => number;
  onReady?: () => void;
}

export function Stage({ children, size = 48, target = [0, 0], distance = 56, onPick, split, offsetFor, onReady }: StageProps) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const [quality, setQuality] = useState<Quality>(narrow ? 'reduced' : 'balanced');
  useEffect(() => { document.body.dataset.render = quality; return () => { delete document.body.dataset.render; }; }, [quality]);
  const high = quality === 'high';
  const dpr: [number, number] = quality === 'reduced' ? [1, 1] : high ? [1, 2] : [1, 1.5];

  return (
    <Canvas
      data-testid="visor-3d"
      dpr={dpr}
      camera={{ fov: 34, near: 1, far: 400, position: [target[0], distance * 0.82, -target[1] + distance * 0.62] }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.82 }}
      onCreated={({ gl }) => { gl.outputColorSpace = THREE.SRGBColorSpace; onReady?.(); }}
    >
      <color attach="background" args={['#10294a']} />
      <fog attach="fog" args={['#10294a', 110, 220]} />
      <QualityGovernor quality={quality} setQuality={setQuality} locked={narrow} />
      <hemisphereLight args={["#cfe6ff", "#1a1020", 0.4]} />
      <directionalLight position={[26, 60, 22]} intensity={1.7} />
      <directionalLight position={[-34, 24, -30]} intensity={0.22} color="#e6c56a" />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 18, 6]} scale={[30, 10, 1]} rotation-x={Math.PI / 2} color="#ffffff" />
          <Lightformer form="rect" intensity={0.9} position={[-18, 6, 0]} scale={[14, 10, 1]} rotation-y={Math.PI / 2} color="#9fdcff" />
          <Lightformer form="rect" intensity={0.5} position={[18, 6, -8]} scale={[10, 8, 1]} rotation-y={-Math.PI / 2} color="#e6c56a" />
        </Environment>
        {/* Plano de la figura: X→x, Y→−z (mirando desde arriba, +Y queda hacia el fondo), Z→altura. */}
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <SkinPlane size={size} split={split} onPick={onPick} offsetFor={offsetFor} />
          {children}
        </group>
      </Suspense>
      <OrbitControls makeDefault target={[target[0], 0, -target[1]]} enablePan maxPolarAngle={Math.PI * 0.47} minDistance={14} maxDistance={140} enableDamping dampingFactor={0.12} />
      <EffectComposer multisampling={high ? 2 : 0} enableNormalPass={false}>
        <SMAA />
        {high ? <N8AO halfRes aoRadius={0.12} intensity={0.22} /> : <></>}
        {high ? <Bloom luminanceThreshold={0.9} intensity={0.18} mipmapBlur /> : <></>}
        {high ? <Vignette offset={0.2} darkness={0.45} /> : <></>}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}
