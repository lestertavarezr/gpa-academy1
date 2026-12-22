import { Component, Suspense, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { makeBackdrop, makeBlobShadow } from './backdrop';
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

const SLAB_DEPTH = 8;
/** El fondo pasa por el mapeo de tonos de la escena: se sube por encima de 1 para que siga viéndose casi blanco. */
const BACKDROP_GAIN = new THREE.Color(2.3, 2.35, 2.45);
/** Capas visibles en el borde del bloque de tejido (profundidad medida desde la superficie). Colores didácticos, no histológicos. */
const LAYERS = [
  { d0: 0, d1: 1.1, top: '#d9a08c', bot: '#c98a76' },     // piel (epidermis y dermis)
  { d0: 1.1, d1: 4.3, top: '#fbe6b0', bot: '#f3d391' },    // grasa subcutánea
  { d0: 4.3, d1: Infinity, top: '#9a3a40', bot: '#6c2129' }, // músculo
];

/** Caras laterales del bloque rectangular [x0,x1]×[y0,y1], con las capas siguiendo el relieve de la piel. */
function slabSides(x0: number, x1: number, y0: number, y1: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const edges: [number, number, number, number][] = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  const c = new THREE.Color();
  for (const [ax, ay, bx, by] of edges) {
    const N = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 1.5));
    for (const L of LAYERS) {
      const base = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const t = i / N, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, h = skinHeight(x, y);
        const zt = Math.max(h - L.d0, -SLAB_DEPTH), zb = Math.max(h - L.d1, -SLAB_DEPTH);
        pos.push(x, y, zt, x, y, zb);
        c.set(L.top); col.push(c.r, c.g, c.b);
        c.set(L.bot); col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < N; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function SkinPlane({ size = 48, split, onPick, offsetFor }: { size?: number; split?: { gap: number }; onPick?: (p: { x: number; y: number }) => void; offsetFor?: (side: 1 | -1) => number }) {
  const [narrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  const maps = useMemo(() => makeSkinMaps(narrow ? 1024 : 2048), [narrow]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({
    map: maps.color, roughnessMap: maps.rough, normalMap: maps.normal, normalScale: new THREE.Vector2(1.5, 1.5),
    roughness: 1, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.42, sheen: 0.22, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff9f86'), envMapIntensity: 0.55, side: THREE.DoubleSide,
  }), [maps]);
  const sideMat = useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.55, clearcoatRoughness: 0.25, side: THREE.DoubleSide }), []);
  useEffect(() => { const r = size / 12; [maps.color, maps.rough, maps.normal].forEach((t) => t.repeat.set(r, r)); }, [maps, size]);

  const mk = (y0: number, y1: number) => {
    const g = new THREE.PlaneGeometry(size, y1 - y0, 128, Math.max(8, Math.round(128 * ((y1 - y0) / size))));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i) + (y0 + y1) / 2;
      pos.setXYZ(i, px, py, skinHeight(px, py));
    }
    g.computeVertexNormals();
    return g;
  };
  const gap = split?.gap ?? 0;
  const half = size / 2;
  const parts = useMemo(() => {
    const ranges: [number, number][] = split ? [[gap / 2, half], [-half, -gap / 2]] : [[-half, half]];
    return ranges.map(([y0, y1]) => ({ top: mk(y0, y1), sides: slabSides(-half, half, y0, y1) }));
  }, [size, gap, split ? 1 : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => parts.forEach((p) => { p.top.dispose(); p.sides.dispose(); }), [parts]);

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!onPick || e.delta > 4) return;
    e.stopPropagation();
    const p = e.object.worldToLocal(e.point.clone());
    onPick({ x: p.x, y: p.y });
  };
  return (
    <group>
      {parts.map((pt, i) => {
        const side: 1 | -1 = split && i === 1 ? -1 : 1;
        const shift = offsetFor ? offsetFor(side) : 0;
        return (
          <group key={i} position={[0, shift, 0]}>
            <mesh geometry={pt.top} material={mat} onClick={click} receiveShadow castShadow />
            <mesh geometry={pt.sides} material={sideMat} receiveShadow />
          </group>
        );
      })}
    </group>
  );
}

export interface StageProps {
  children?: ReactNode;
  size?: number;
  target?: [number, number];
  distance?: number;
  onPick?: (p: { x: number; y: number }) => void;
  split?: { gap: number };
  offsetFor?: (side: 1 | -1) => number;
  onReady?: () => void;
  /** 'auto' deja decidir al gobernador de fps; los otros niveles lo fijan. */
  quality?: Quality | 'auto';
  /** Sin bloque de piel ni sombra de contacto: la escena trae su propio tejido (p. ej. un tendón). */
  bare?: boolean;
  /** Giro de la cámara alrededor del eje vertical (rad): 0 mira a lo largo del eje Y del plano; π/2 mira de lado. */
  azimuth?: number;
}

export function Stage({ children, size = 48, target = [0, 0], distance = 56, onPick, split, offsetFor, onReady, quality: qualityProp = 'auto', bare = false, azimuth = 0 }: StageProps) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const [auto, setAuto] = useState<Quality>(narrow ? 'reduced' : 'balanced');
  const quality: Quality = qualityProp === 'auto' ? auto : qualityProp;
  useEffect(() => { document.body.dataset.render = quality; return () => { delete document.body.dataset.render; }; }, [quality]);
  const high = quality === 'high';
  const shadowsOn = quality !== 'reduced';
  const dpr: [number, number] = quality === 'reduced' ? [1, 1] : high ? [1, 2] : [1, 1.5];
  const backdrop = useMemo(() => makeBackdrop(), []);
  const blob = useMemo(() => makeBlobShadow(), []);
  const R = size * 0.7;

  return (
    <Canvas
      data-testid="visor-3d"
      shadows={shadowsOn}
      dpr={dpr}
      camera={{ fov: 34, near: 1, far: 700, position: [target[0] + distance * 0.62 * Math.sin(azimuth), distance * 0.82, -target[1] + distance * 0.62 * Math.cos(azimuth)] }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.74 }}
      onCreated={({ gl }) => { gl.outputColorSpace = THREE.SRGBColorSpace; gl.shadowMap.type = THREE.PCFSoftShadowMap; onReady?.(); }}
    >
      <color attach="background" args={['#e4eaf2']} />
      <mesh renderOrder={-10} scale={[-1, 1, 1]}><sphereGeometry args={[300, 32, 16]} /><meshBasicMaterial map={backdrop} color={BACKDROP_GAIN} side={THREE.BackSide} depthWrite={false} toneMapped={false} fog={false} /></mesh>
      <QualityGovernor quality={quality} setQuality={setAuto} locked={narrow || qualityProp !== 'auto'} />
      <hemisphereLight args={['#ffffff', '#c9b3a6', 0.55]} />
      <directionalLight position={[target[0] + 36, 44, -target[1] + 22]} intensity={1.55} castShadow={shadowsOn}
        shadow-mapSize={[high ? 2048 : 1024, high ? 2048 : 1024]} shadow-camera-left={-R} shadow-camera-right={R} shadow-camera-top={R} shadow-camera-bottom={-R}
        shadow-camera-near={10} shadow-camera-far={220} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={4} />
      <directionalLight position={[-34, 24, -30]} intensity={0.4} color="#fff1e2" />
      <directionalLight position={[-20, 30, 40]} intensity={0.35} color="#ffffff" />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.4} position={[0, 18, 6]} scale={[30, 10, 1]} rotation-x={Math.PI / 2} color="#ffffff" />
          <Lightformer form="rect" intensity={1.0} position={[-18, 6, 0]} scale={[14, 10, 1]} rotation-y={Math.PI / 2} color="#ffffff" />
          <Lightformer form="rect" intensity={0.6} position={[18, 6, -8]} scale={[10, 8, 1]} rotation-y={-Math.PI / 2} color="#fff1e2" />
        </Environment>
        {/* Plano de la figura: X→x, Y→−z (mirando desde arriba, +Y queda hacia el fondo), Z→altura. */}
        <group rotation={[-Math.PI / 2, 0, 0]}>
          {!bare && (
            <>
              <mesh position={[0, 0, -SLAB_DEPTH - 0.1]} renderOrder={-1}>
                <planeGeometry args={[size * 1.7, size * 1.7]} />
                <meshBasicMaterial map={blob} transparent depthWrite={false} />
              </mesh>
              <SkinPlane size={size} split={split} onPick={onPick} offsetFor={offsetFor} />
            </>
          )}
          {children}
        </group>
      </Suspense>
      <OrbitControls makeDefault target={[target[0], 0, -target[1]]} enablePan maxPolarAngle={Math.PI * 0.47} minDistance={14} maxDistance={160} enableDamping dampingFactor={0.12} />
      <EffectComposer multisampling={high ? 2 : 0} enableNormalPass={false}>
        <SMAA />
        {high ? <N8AO halfRes aoRadius={0.12} intensity={0.22} /> : <></>}
        {high ? <Bloom luminanceThreshold={0.9} intensity={0.18} mipmapBlur /> : <></>}
        {high ? <Vignette offset={0.2} darkness={0.18} /> : <></>}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}
