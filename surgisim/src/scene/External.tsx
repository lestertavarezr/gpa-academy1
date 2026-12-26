'use client';

import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  PlaneGeometry,
  Quaternion,
  TubeGeometry,
  Vector3,
} from 'three';
import { useSim } from '../ui/store';
import { guidePoints, skinHeight } from './geometry';
import { noise, smoothstep } from './noise';
import { Tool, TrocarBody } from './OperatingTools';
import { fine } from './shapes';
import { clothMap } from './textures';
import { Tissue } from './Tissue';
import type { Port, SceneData } from './registry';
import type { WorldProps } from './worlds';

/** Every shaft points at the working area under the right costal margin. */
const WORK_AREA = new Vector3(-0.6, 0.9, -2.4);
/** Rounded opening in the surgical drapes. */
const OPENING = { x: -0.4, y: 0.6, width: 2.45, height: 2.25 };

/** Edge of the opening, or a scaled copy of it, at an angle. */
function around(angle: number, grow = 0): { x: number; y: number } {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const round = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5);
  return { x: OPENING.x + c * (round * OPENING.width + grow), y: OPENING.y + s * (round * OPENING.height + grow) };
}

const bodyHeight = (x: number, y: number) => {
  const h = skinHeight(x, y);
  return h > -1.6 ? h : -1.6 - 1.6 * (1 - Math.exp((h + 1.6) / 1.6));
};

/** Cloth: long soft creases that fan out from the opening. */
function creases(x: number, y: number, angle: number, away: number): number {
  const wander = noise(x * 0.35, y * 0.35, 4) * 1.6;
  const ridge = (f: number, z: number) =>
    (1 - Math.abs(noise(Math.cos(angle) * f + wander, Math.sin(angle) * f + wander, z + away * 0.12))) ** 3;
  return smoothstep(0, 1.4, away) * (0.34 * ridge(4.5, 1) + 0.16 * ridge(10, 7)) + 0.05 * noise(x * 1.3, y * 1.3, 2);
}

function drapeShape(): BufferGeometry {
  const [rings, sides] = [fine(90), fine(360)];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const away = 16 * (i / rings) ** 2.1;
    for (let j = 0; j <= sides; j++) {
      const angle = ((j % sides) / sides) * Math.PI * 2;
      const { x, y } = around(angle, away);
      position.push(x, y, bodyHeight(x, y) + 0.07 + creases(x, y, angle, away));
      uv.push(x * 2.5, y * 2.5);
      if (i < rings && j < sides) {
        const a = i * (sides + 1) + j;
        const b = a + sides + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const hemShape = () =>
  new TubeGeometry(
    new CatmullRomCurve3(
      Array.from({ length: 120 }, (_, i) => {
        const { x, y } = around((i / 120) * Math.PI * 2);
        return new Vector3(x, y, bodyHeight(x, y) + 0.07);
      }),
      true,
    ),
    fine(360),
    0.07,
    12,
    true,
  );

function skinShape(): BufferGeometry {
  const g = new PlaneGeometry(6.4, 6, fine(190), fine(180));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i) + OPENING.x, p.getY(i) + OPENING.y];
    p.setXYZ(i, x, y, skinHeight(x, y) + 0.012 * noise(x * 1.6, y * 1.6, 8));
  }
  g.computeVertexNormals();
  return g;
}

function Trocar({ port, instruments }: { port: Port; instruments: string[] }) {
  const quaternion = useMemo(() => {
    const out = new Vector3(...port.position).sub(WORK_AREA).normalize();
    return new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out);
  }, [port]);
  const inside = instruments.filter((i) => i !== 'trocar').at(-1);
  return (
    <>
      <mesh
        position={[port.position[0], port.position[1], skinHeight(port.position[0], port.position[1]) + 0.012]}
        scale={[1.5, 0.75, 1]}
      >
        <ringGeometry args={[0.06, 0.15, 32]} />
        <meshStandardMaterial color="#8f2c24" roughness={0.5} />
      </mesh>
      <group position={port.position} quaternion={quaternion}>
        <TrocarBody />
        {inside && (
          <group position={[0, -0.75, 0]}>
            <Tool id={inside} />
          </group>
        )}
      </group>
    </>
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
function Table({ port, instruments }: { port: Port; instruments: string[] }) {
  return (
    <group position={[port.position[0], port.position[1], port.position[2] + 0.1]}>
      <RoundedBox args={[1.9, 2.9, 0.08]} radius={0.04} castShadow receiveShadow>
        <meshStandardMaterial color="#c3ccd0" metalness={0.8} roughness={0.35} />
      </RoundedBox>
      <RoundedBox args={[1.74, 2.74, 0.06]} radius={0.03} position={[0, 0, 0.04]} receiveShadow>
        <meshStandardMaterial color="#3d6d9c" map={clothMap()} roughness={0.95} />
      </RoundedBox>
      {instruments.map((id, i) => (
        <group key={id} position={[-0.78, 1.12 - i * 0.37, 0.15]} rotation={[0, 0, -Math.PI / 2]} scale={0.46}>
          <Tool id={id} />
        </group>
      ))}
    </group>
  );
}

export function External({ scene, done, hidden: absent }: WorldProps) {
  const hidden = useSim((s) => s.anatomy && s.hiddenLayers.includes('skin'));
  // Trocars come out to close.
  const suturing = useSim((s) => s.tool === 'suture');
  const skin = useMemo(skinShape, []);
  const drape = useMemo(drapeShape, []);
  const hem = useMemo(hemShape, []);
  const placed = done.filter((d) => d.startsWith('select_instrument:')).map((d) => d.split(':'));
  const closed = done.includes('suture:umbilical-line');
  const open = done.includes('cut:umbilical-incision') || placed.some(([, port]) => port === 'port-umbilical');
  const table = scene.ports.find((p) => p.id === 'instrument-table');

  return (
    <>
      {!hidden && (
        <mesh castShadow receiveShadow geometry={skin}>
          <Tissue color="#c48a68" rim="#e3b092" mottle={0.16} bump={0.007} scale={7} gloss={0.12} />
        </mesh>
      )}
      <mesh castShadow receiveShadow geometry={drape}>
        <meshLambertMaterial color="#3a6389" map={clothMap()} side={DoubleSide} />
      </mesh>
      <mesh castShadow receiveShadow geometry={hem}>
        <meshStandardMaterial color="#4c7ba3" roughness={0.9} />
      </mesh>
      {open && <Wound scene={scene} closed={closed} />}
      {table && !absent.includes(table.id) && (
        <Table port={table} instruments={placed.filter(([, id]) => id === table.id).map(([, , i]) => i)} />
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
