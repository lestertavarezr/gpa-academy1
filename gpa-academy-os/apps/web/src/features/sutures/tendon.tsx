import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { EDGE } from '@gpa/shared';

/** Tendón didáctico (figura de práctica): dos cabos de un tendón seccionado sobre un campo estéril. Medidas en mm de la figura. */
export const TENDON = { cx: -2, rx: 11, rz: 4.4, top: 0.55, length: 38 };
const ZC = TENDON.top - TENDON.rz;
const DRAPE_Z = -9;

function hash(n: number) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

/** Fibras longitudinales y fino ondulado (crimp) en un canvas teselable; las fibras corren a lo largo del tendón. */
export function makeFiberTexture(): THREE.CanvasTexture {
  const W = 512, H = 64;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const col = new Float32Array(W);
  for (let x = 0; x < W; x++) col[x] = 0.9 + hash(x) * 0.07 + (hash(Math.floor(x / 6) + 900) - 0.5) * 0.06;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const crimp = 0.965 + 0.035 * Math.sin((y / H) * Math.PI * 2);
    const v = Math.min(1, col[x] * crimp);
    const i = (y * W + x) * 4;
    img.data[i] = 255 * v; img.data[i + 1] = 247 * v; img.data[i + 2] = 232 * v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.repeat.set(1, TENDON.length / 5);
  return t;
}

const sgnPow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p);

/** Un cabo: tubo de sección achatada (superelipse) con engrosamiento y bordes deshilachados en el extremo seccionado. */
export function stumpGeometry(sign: 1 | -1) {
  const N = 40, M = 56, L = TENDON.length;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const fray = (j: number) => 0.2 + hash(j * 3.7 + sign) * 1.3;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const sw = 1 + 0.07 * Math.max(0, (t - 0.8) / 0.2) ** 2;
    for (let j = 0; j <= M; j++) {
      const th = (j % M) / M * Math.PI * 2;
      const ex = TENDON.rx * sw * sgnPow(Math.cos(th), 2 / 3) + Math.sin(th * 7 + t * 5) * 0.1;
      const ez = TENDON.rz * sw * sgnPow(Math.sin(th), 2 / 3);
      let y = sign * (EDGE + L * (1 - t));
      if (i === N) y -= sign * fray(j % M);
      pos.push(TENDON.cx + ex, y, ZC + ez);
      uv.push(j / M, t * 1);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + 1, c = a + (M + 1), d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const tube = new THREE.BufferGeometry();
  tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tube.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tube.setIndex(idx);
  tube.computeVertexNormals();

  // Cara seccionada: abanico desde el centro hasta el último anillo.
  const last = N * (M + 1);
  const cp: number[] = [TENDON.cx, sign * EDGE - sign * 0.6, ZC], ci: number[] = [];
  for (let j = 0; j < M; j++) cp.push(pos[(last + j) * 3], pos[(last + j) * 3 + 1], pos[(last + j) * 3 + 2]);
  for (let j = 0; j < M; j++) ci.push(0, 1 + j, 1 + ((j + 1) % M));
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  cap.setIndex(ci);
  cap.computeVertexNormals();
  return { tube, cap };
}

/** Fibrillas sueltas en el extremo seccionado (posiciones deterministas). */
function fibrils(sign: 1 | -1) {
  return Array.from({ length: 30 }, (_, k) => {
    const a = hash(k * 1.3 + sign * 9) * Math.PI * 2, r = Math.sqrt(hash(k * 2.1 + 5 + sign)) * 0.88;
    const len = 1.4 + hash(k * 4.9 + 3) * 3.2;
    const x = TENDON.cx + Math.cos(a) * TENDON.rx * r, z = ZC + Math.sin(a) * TENDON.rz * r * 0.8;
    return { x, z, len, y: sign * (EDGE - 0.4) - sign * len / 2, tx: (hash(k + 40) - 0.5) * 0.5, tz: (hash(k + 80) - 0.5) * 0.5 };
  });
}

export function TendonBase({ approach, onPick }: { approach: number; onPick?: (p: { x: number; y: number }) => void }) {
  const tex = useMemo(makeFiberTexture, []);
  const geos = useMemo(() => ({ 1: stumpGeometry(1), '-1': stumpGeometry(-1) }), []);
  const fib = useMemo(() => ({ 1: fibrils(1), '-1': fibrils(-1) }), []);
  const tendonMat = useMemo(() => new THREE.MeshPhysicalMaterial({ map: tex, color: '#f6ecd9', roughness: 0.4, clearcoat: 0.65, clearcoatRoughness: 0.28, sheen: 0.4, sheenColor: new THREE.Color('#fff4da'), side: THREE.DoubleSide }), [tex]);
  const capMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#e8d2b0', roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide }), []);
  const fibMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#f6ead0', roughness: 0.4, clearcoat: 0.5 }), []);
  useEffect(() => () => { tex.dispose(); tendonMat.dispose(); capMat.dispose(); fibMat.dispose(); Object.values(geos).forEach((g) => { g.tube.dispose(); g.cap.dispose(); }); }, [tex, tendonMat, capMat, fibMat, geos]);
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!onPick || e.delta > 4) return;
    e.stopPropagation();
    const p = e.object.worldToLocal(e.point.clone());
    onPick({ x: p.x, y: p.y });
  };
  return (
    <group>
      <mesh position={[0, 0, DRAPE_Z]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color="#1f6485" roughness={0.9} />
      </mesh>
      {([1, -1] as const).map((sign) => (
        <group key={sign} position={[0, -sign * approach / 2, 0]}>
          <mesh geometry={geos[sign].tube} material={tendonMat} onClick={click} castShadow receiveShadow />
          <mesh geometry={geos[sign].cap} material={capMat} onClick={click} castShadow />
          {fib[sign].map((f, i) => (
            <mesh key={i} position={[f.x, f.y, f.z]} rotation={[f.tx, 0, f.tz]} material={fibMat} castShadow>
              <cylinderGeometry args={[0.13, 0.04, f.len, 6]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
