'use client';

import { useMemo } from 'react';
import { BufferGeometry, CatmullRomCurve3, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { useSim } from '../ui/store';
import { guidePoints, skinHeight } from './geometry';
import type { Port, SceneData } from './registry';
import type { WorldProps } from './worlds';

/** Every shaft points at the working area under the right costal margin. */
const WORK_AREA = new Vector3(-0.6, 0.9, -2.4);
/** Opening in the surgical drapes. */
const WINDOW = { left: -2.8, right: 2, bottom: -1.6, top: 2.8 };

/** The abdominal surface over the whole field, or only the part outside the window. */
function surface(size: number, segments: number, lift: number, drape: boolean): BufferGeometry {
  const g = new PlaneGeometry(size, size, segments, segments);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i), p.getY(i)];
    const folds = drape ? 0.03 * Math.sin(x * 3 + Math.sin(y * 1.3) * 2) * Math.sin(y * 1.7) : 0;
    p.setZ(i, Math.max(-4, skinHeight(x, y)) + lift + folds);
  }
  if (drape) {
    const index = Array.from(g.index!.array);
    const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const tri = index.slice(i, i + 3);
      const cx = tri.reduce((a, v) => a + p.getX(v), 0) / 3;
      const cy = tri.reduce((a, v) => a + p.getY(v), 0) / 3;
      const open = cx > WINDOW.left && cx < WINDOW.right && cy > WINDOW.bottom && cy < WINDOW.top;
      if (!open) kept.push(...tri);
    }
    g.setIndex(kept);
  }
  g.computeVertexNormals();
  return g;
}

function Trocar({ port, instruments }: { port: Port; instruments: string[] }) {
  const quaternion = useMemo(() => {
    const out = new Vector3(...port.position).sub(WORK_AREA).normalize();
    return new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out);
  }, [port]);
  const tint = instruments.at(-1) === 'laparoscope' ? '#22282a' : '#aeb9bc';
  return (
    <group position={port.position} quaternion={quaternion}>
      <mesh castShadow receiveShadow position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.13, 0.1, 0.5, 24]} />
        <meshStandardMaterial color="#e9eef0" roughness={0.4} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.2, 0.18, 0.18, 24]} />
        <meshStandardMaterial color="#2b7f88" roughness={0.4} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 1.4, 16]} />
        <meshStandardMaterial color={tint} metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.95, 0]}>
        <capsuleGeometry args={[0.13, 0.3, 6, 16]} />
        <meshStandardMaterial color="#2d3a3e" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Wound({ scene, closed }: { scene: SceneData; closed: boolean }) {
  const { edge, stitches } = useMemo(() => {
    const points = guidePoints(
      scene,
      scene.guides.find((g) => g.id === 'umbilical-line')!,
    );
    const onSkin = (v: Vector3, up = 0) => new Vector3(v.x, v.y, skinHeight(v.x, v.y) + up);
    return {
      edge: new CatmullRomCurve3(points.map((p) => onSkin(p))),
      stitches: [4, 9, 15, 20].map((i) => {
        const p = points[i];
        const offset = (dy: number) => new Vector3(p.x, p.y + dy, 0);
        return new CatmullRomCurve3([onSkin(offset(-0.1)), onSkin(p, 0.06), onSkin(offset(0.1))]);
      }),
    };
  }, [scene]);
  return (
    <>
      <mesh castShadow receiveShadow>
        <tubeGeometry args={[edge, 32, closed ? 0.012 : 0.03, 8]} />
        <meshStandardMaterial color={closed ? '#9a5541' : '#8c2f27'} roughness={0.6} />
      </mesh>
      {closed &&
        stitches.map((curve, i) => (
          <mesh castShadow receiveShadow key={i}>
            <tubeGeometry args={[curve, 12, 0.014, 6]} />
            <meshStandardMaterial color="#20304a" />
          </mesh>
        ))}
    </>
  );
}

/** Side table: each instrument chosen is laid out on it. */
function Table({ port, count }: { port: Port; count: number }) {
  return (
    <group position={[port.position[0], port.position[1], port.position[2] - 0.12]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.7, 2.6, 0.08]} />
        <meshStandardMaterial color="#3f8f97" roughness={0.9} />
      </mesh>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[0, 1.08 - i * 0.29, 0.1]}>
          <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, 1.05, 12]} />
            <meshStandardMaterial color="#cfd6d9" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh castShadow position={[0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.07, 0.2, 6, 12]} />
            <meshStandardMaterial color="#22282a" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function External({ scene, done, hidden: absent }: WorldProps) {
  const hidden = useSim((s) => s.anatomy && s.hiddenLayers.includes('skin'));
  // Trocars come out to close.
  const suturing = useSim((s) => s.tool === 'suture');
  const skin = useMemo(() => surface(8, 160, 0, false), []);
  // 0.2 grid, so the window edges fall on grid lines.
  const drape = useMemo(() => surface(24, 120, 0.05, true), []);
  const placed = done.filter((d) => d.startsWith('select_instrument:')).map((d) => d.split(':'));
  const closed = done.includes('suture:umbilical-line');
  const open = done.includes('cut:umbilical-incision') || placed.some(([, port]) => port === 'port-umbilical');
  const table = scene.ports.find((p) => p.id === 'instrument-table');

  return (
    <>
      {!hidden && (
        <mesh castShadow receiveShadow geometry={skin}>
          <meshStandardMaterial color="#cf9877" roughness={0.7} />
        </mesh>
      )}
      <mesh castShadow receiveShadow geometry={drape}>
        <meshStandardMaterial color="#26747c" roughness={0.95} />
      </mesh>
      {open && <Wound scene={scene} closed={closed} />}
      {table && !absent.includes(table.id) && (
        <Table port={table} count={placed.filter(([, id]) => id === table.id).length} />
      )}
      {!closed &&
        !suturing &&
        scene.ports
          .filter((p) => p !== table)
          .map((port) => {
            const instruments = placed.filter(([, id]) => id === port.id).map(([, , instrument]) => instrument);
            return instruments.length > 0 && <Trocar key={port.id} port={port} instruments={instruments} />;
          })}
    </>
  );
}
