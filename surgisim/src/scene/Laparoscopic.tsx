'use client';

import type { ThreeEvent } from '@react-three/fiber';
import { useMemo, type ReactNode } from 'react';
import { BackSide, Matrix4, Quaternion, Vector3, type BufferGeometry, type InstancedMesh } from 'three';
import { useSim } from '../ui/store';
import { curveOf } from './geometry';
import { Grasper } from './Instruments';
import { noise, random, smoothstep } from './noise';
import type { SceneData, Vec3 } from './registry';
import type { WorldProps } from './worlds';
import { curve, fatSheet, liverShape, organTube, profile, rightLobe } from './shapes';
import { fibreMap, vesselMap } from './textures';
import { Tissue, type TissueProps } from './Tissue';

/** Hides with its layer and answers clicks in anatomy mode. */
function Structure({ scene, id, children }: { scene: SceneData; id: string; children: ReactNode }) {
  const layer = scene.structures.find((s) => s.id === id)!.layer;
  const hidden = useSim((s) => s.anatomy && s.hiddenLayers.includes(layer));
  if (hidden) return null;
  return (
    <group
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const { anatomy, set } = useSim.getState();
        if (!anatomy || e.delta > 4) return;
        e.stopPropagation();
        set({ selected: id });
      }}
    >
      {children}
    </group>
  );
}

const useSelected = (id: string) => useSim((s) => s.anatomy && s.selected === id);

function Organ({ geometry, position, ...tissue }: { geometry: BufferGeometry; position?: Vec3 } & TissueProps) {
  return (
    <mesh geometry={geometry} position={position} castShadow receiveShadow>
      <Tissue {...tissue} />
    </mesh>
  );
}

const DUCT: TissueProps = { color: '#97a052', rim: '#e6dd9a', mottle: 0.22, scale: 5, bump: 0.01, gloss: 0.6 };
const ARTERY: TissueProps = { color: '#a8221f', rim: '#f39a86', mottle: 0.2, scale: 6, bump: 0.008, gloss: 0.6 };

function Vessel({
  scene,
  id,
  cutAt,
  radius,
  ...tissue
}: { scene: SceneData; id: string; cutAt?: number; radius?: (t: number) => number } & TissueProps) {
  const tube = scene.tubes[id];
  const selected = useSelected(id);
  const parts = useMemo(() => {
    const path = curveOf(tube);
    const r = (t: number, a: number) =>
      tube.radius * (radius ? radius(t) : 1) * (1 + 0.05 * noise(t * 14, Math.cos(a) * 1.5, Math.sin(a) * 1.5));
    return cutAt === undefined
      ? [organTube(path, r)]
      : [organTube(path, r, { to: cutAt - 0.06 }), organTube(path, r, { from: cutAt + 0.06 })];
  }, [tube, cutAt, radius]);
  return (
    <Structure scene={scene} id={id}>
      {parts.map((g, i) => (
        <Organ key={`${parts.length}-${i}`} geometry={g} selected={selected} {...tissue} />
      ))}
    </Structure>
  );
}

function Clip({ scene, marker }: { scene: SceneData; marker: string }) {
  const m = scene.markers.find((x) => x.id === marker)!;
  const tube = scene.tubes[m.tube];
  const { position, quaternion } = useMemo(() => {
    const path = curveOf(tube);
    return {
      position: path.getPointAt(m.at),
      quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), path.getTangentAt(m.at)),
    };
  }, [tube, m.at]);
  const r = tube.radius + 0.025;
  return (
    <group position={position} quaternion={quaternion}>
      <mesh castShadow scale={[1, 1, 1.7]}>
        <torusGeometry args={[r, 0.03, 12, 32]} />
        <meshStandardMaterial color="#e4eaec" metalness={0.9} roughness={0.22} />
      </mesh>
      <mesh castShadow position={[0, r + 0.05, 0]}>
        <boxGeometry args={[0.07, 0.12, 0.09]} />
        <meshStandardMaterial color="#e4eaec" metalness={0.9} roughness={0.22} />
      </mesh>
    </group>
  );
}

const wide = profile([
  [0, 0.13],
  [0.06, 0.15],
  [0.17, 0.34],
  [0.27, 0.4],
  [0.36, 0.42],
  [0.62, 0.62],
  [0.84, 0.62],
  [0.95, 0.46],
  [1, 0.2],
]);

/** Where the gallbladder meets the cystic duct. */
const NECK: Vec3 = [-0.6, -0.2, 0.25];

function Gallbladder({
  scene,
  freed,
  raised,
  children,
}: {
  scene: SceneData;
  freed: boolean;
  /** Fundus held up by its grasper; otherwise it hangs from the neck. */
  raised: boolean;
  /** What still joins it to the liver; moves with it. */
  children: ReactNode;
}) {
  const selected = useSelected('gallbladder');
  const geometry = useMemo(() => {
    const path = curve([
      [-0.6, -0.2, 0.25],
      [-0.86, 0.02, 0.42],
      [-1.12, 0.52, 0.42],
      [-1.62, 1.25, 0.35],
      [-2.25, 2.05, 0.3],
    ]);
    return organTube(path, (t, a) => wide(t) * (1 + 0.035 * noise(t * 7, Math.cos(a) * 1.6, Math.sin(a) * 1.6)), {
      segments: 100,
      sides: 44,
    });
  }, []);
  return (
    <Structure scene={scene} id="gallbladder">
      <group
        position={[NECK[0] - (freed ? 0.35 : 0), NECK[1] - (freed ? 0.3 : 0), NECK[2] + (freed ? 0.55 : 0)]}
        rotation-z={raised ? 0 : 0.36}
      >
        <Organ
          position={[-NECK[0], -NECK[1], -NECK[2]]}
          geometry={geometry}
          color="#789070"
          rim="#dfe0b0"
          map={vesselMap(11, 13, 5)}
          mottle={0.32}
          scale={1.8}
          bump={0.02}
          gloss={0.7}
          selected={selected}
        />
        <group position={[-NECK[0], -NECK[1], -NECK[2]]}>{children}</group>
      </group>
    </Structure>
  );
}

function Liver({ scene }: { scene: SceneData }) {
  const selected = useSelected('liver');
  const sulcus = useSelected('rouviere-sulcus');
  const geometry = useMemo(liverShape, []);
  const lobe = useMemo(rightLobe, []);
  return (
    <Structure scene={scene} id="liver">
      <mesh
        geometry={geometry}
        position={[-0.7, 2.75, -1.1]}
        rotation={[0.1, 0, -0.12]}
        scale={[4.6, 1.95, 1.7]}
        castShadow
        receiveShadow
      >
        <Tissue color="#7a2c22" rim="#c9705a" mottle={0.3} scale={2.6} bump={0.016} gloss={0.65} selected={selected} />
      </mesh>
      <group
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (!useSim.getState().anatomy || e.delta > 4) return;
          e.stopPropagation();
          useSim.getState().set({ selected: 'rouviere-sulcus' });
        }}
      >
        <mesh geometry={lobe} position={[-3.3, 0.75, -1]} scale={[1.7, 1.5, 1.4]} castShadow receiveShadow>
          <Tissue color="#7a2c22" rim="#c9705a" mottle={0.3} scale={2.6} bump={0.016} gloss={0.65} selected={sulcus} />
        </mesh>
      </group>
    </Structure>
  );
}

/** Peritoneal sheet with its fat. Once opened, only a torn fringe is left. */
function Peritoneum({ scene, open }: { scene: SceneData; open: 'no' | 'front' | 'all' }) {
  const anatomy = useSim((s) => s.anatomy);
  const selected = useSelected('peritoneum');
  const geometry = useMemo(() => {
    const extent = (x: number, y: number) =>
      Math.hypot((x - 0.55) / 1.55, (y - 0.02) / 1.25) + 0.1 * noise(x * 2.4, y * 2.4, 2);
    return fatSheet({
      x: [-1.3, 2.4],
      y: [-1.6, 1.7],
      columns: 120,
      rows: 105,
      lobe: 0.3,
      relief: 0.08,
      fat: (x, y) => 0.45 + 0.5 * smoothstep(-0.2, 0.35, noise(x * 1.9, y * 1.9, 12)),
      base: (x, y) => 0.42 - 0.38 * extent(x, y) ** 3 + 0.05 * noise(x * 1.7, y * 1.7),
      alpha: (x, y) => {
        const e = extent(x, y);
        const sheet = (anatomy ? 0.7 : 0.94) * smoothstep(1.08, 0.86, e) * (0.82 + 0.18 * noise(x * 3, y * 3, 7));
        const torn = sheet * smoothstep(0.8, 0.95, e + 0.12 * noise(x * 6, y * 6, 4));
        if (open === 'no') return sheet;
        // Below the duct it stays until the posterior leaf is opened.
        return open === 'all'
          ? torn
          : torn + (sheet - torn) * smoothstep(-0.25, -0.5, y + 0.1 * noise(x * 5, y * 5, 8));
      },
    });
  }, [anatomy, open]);
  return (
    <Structure scene={scene} id="peritoneum">
      <mesh geometry={geometry} receiveShadow renderOrder={1}>
        <Tissue
          color="#ffffff"
          rim="#ffe2b0"
          vertexColors
          transparent
          map={vesselMap(5, 9, 4)}
          mottle={0.18}
          bump={0.012}
          gloss={0.55}
          selected={selected}
        />
      </mesh>
    </Structure>
  );
}

/** Loose fat lobules along the colon. */
function Lobules() {
  const place = (mesh: InstancedMesh | null) => {
    if (!mesh) return;
    const rnd = random(8);
    const path = curve(COLON);
    const m = new Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      const cluster = Math.floor(i / 7);
      const p = path.getPointAt(0.12 + (0.7 * cluster) / (mesh.count / 7));
      const s = 0.09 + rnd() * 0.12;
      m.compose(
        new Vector3(
          p.x + 0.3 + (rnd() - 0.5) * 0.5,
          p.y + 0.55 + (rnd() - 0.5) * 0.4,
          p.z + 0.45 + (rnd() - 0.5) * 0.3,
        ),
        new Quaternion().setFromAxisAngle(new Vector3(rnd(), rnd(), rnd()).normalize(), rnd() * 6),
        new Vector3(s * (1 + rnd() * 0.5), s, s),
      );
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return (
    <instancedMesh ref={place} args={[undefined, undefined, 42]} castShadow receiveShadow frustumCulled={false}>
      <sphereGeometry args={[1, 18, 12]} />
      <meshPhysicalMaterial color="#d99a2e" roughness={0.5} clearcoat={0.5} clearcoatRoughness={0.35} />
    </instancedMesh>
  );
}

const COLON: [number, number, number][] = [
  [-5.4, -0.9, -0.6],
  [-3.7, -1.3, -0.1],
  [-2.5, -2.1, 0.15],
  [-1.9, -3.2, 0.1],
  [-1.9, -4.8, -0.2],
];

/** Neighbouring organs: context only, nothing here is interactive. */
function Surroundings() {
  const { bed, duodenum, colon, taenia } = useMemo(() => {
    const colonPath = curve(COLON);
    const haustra = (t: number, a: number) =>
      0.74 *
      (0.86 + 0.17 * Math.abs(Math.sin(t * Math.PI * 9)) ** 0.6) *
      (1 + 0.04 * noise(t * 20, Math.cos(a) * 2, Math.sin(a) * 2));
    return {
      bed: fatSheet({
        x: [-7, 7],
        y: [-3.6, 3.4],
        columns: 290,
        rows: 160,
        lobe: 0.36,
        relief: 0.24,
        // Thick in the hepatoduodenal ligament and below; bare serosa towards the liver.
        fat: (x, y) => {
          const ligament = Math.exp(-(((x - 1.75 + 0.1 * y) / 0.75) ** 2)) * smoothstep(1.5, 0.6, y);
          const omentum = smoothstep(-0.5, -1.7, y + 0.25 * Math.sin(x * 1.3));
          return smoothstep(0.25, 0.7, Math.max(ligament, omentum) + 0.32 * noise(x * 1.8, y * 1.8, 6));
        },
        base: (x, y) =>
          -0.62 -
          0.45 * Math.exp(-((x - 0.7) ** 2 + (y - 0.55) ** 2) / 1.3) -
          0.7 * smoothstep(1.2, 2.6, y) +
          0.25 * noise(x * 0.7, y * 0.7, 3),
      }),
      duodenum: organTube(
        curve([
          [5.6, -0.4, -0.5],
          [3.7, -1.25, 0],
          [2.3, -1.95, 0.2],
          [0.9, -2.3, 0.2],
          [-0.2, -2.9, 0.05],
          [-0.6, -4.6, -0.3],
        ]),
        (t, a) =>
          (0.58 + 0.6 * smoothstep(0.42, 0, t)) *
          (1 +
            0.035 * Math.sin(t * 60 + Math.sin(a) * 1.5) * smoothstep(0.35, 0.5, t) +
            0.05 * noise(t * 9, Math.cos(a) * 1.6, Math.sin(a) * 1.6)),
        { segments: 130, sides: 36 },
      ),
      colon: organTube(colonPath, haustra, { segments: 150, sides: 36 }),
      taenia: organTube(curve(COLON.map(([x, y, z]) => [x + 0.12, y + 0.22, z + 0.64])), () => 0.07, {
        segments: 100,
        sides: 12,
      }),
    };
  }, []);
  return (
    <>
      <mesh scale={[9, 8, 7]} rotation={[0.2, 0, 0]}>
        <sphereGeometry args={[1, 64, 48]} />
        <meshStandardMaterial color="#9c4a3f" map={wall()} roughness={0.75} side={BackSide} />
      </mesh>
      <Organ
        geometry={bed}
        color="#ffffff"
        rim="#f3c793"
        vertexColors
        map={vesselMap(21, 10, 4)}
        mottle={0.2}
        bump={0.014}
        gloss={0.5}
      />
      <Organ
        geometry={duodenum}
        color="#cf7f69"
        rim="#ffd3bd"
        map={vesselMap(31, 22, 5)}
        mottle={0.22}
        scale={2.2}
        bump={0.016}
        gloss={0.65}
      />
      <Organ
        geometry={colon}
        color="#c08468"
        rim="#ffdcc2"
        map={vesselMap(41, 24, 4)}
        mottle={0.24}
        scale={2}
        bump={0.016}
        gloss={0.6}
      />
      <Organ geometry={taenia} color="#e8c3a4" rim="#fff0dc" mottle={0.15} gloss={0.5} />
      <Lobules />
    </>
  );
}

const wall = () => {
  const t = fibreMap(3);
  t.repeat.set(10, 3);
  return t;
};

const ductFlare = (t: number) =>
  1 + 0.35 * smoothstep(0.12, 0, t) + 0.3 * smoothstep(0.85, 1, t) + 0.06 * Math.sin(t * 46);

/** Tissue that joins the gallbladder to the liver until it is dissected. */
function Plate({ from, to, width }: { from: Vec3; to: Vec3; width: number }) {
  const geometry = useMemo(() => {
    const middle: Vec3 = [(from[0] + to[0]) / 2 + 0.06, (from[1] + to[1]) / 2 + 0.05, (from[2] + to[2]) / 2];
    return organTube(
      curve([from, middle, to]),
      (t, a) => width * (1 + 0.1 * noise(t * 5, Math.cos(a) * 1.5, Math.sin(a) * 1.5)),
      {
        segments: 36,
        sides: 20,
      },
    );
  }, [from, to, width]);
  return (
    <Organ geometry={geometry} color="#b9836a" rim="#efcdb0" map={vesselMap(61, 12, 4)} mottle={0.25} gloss={0.6} />
  );
}
const LOWER_PLATE: [Vec3, Vec3] = [
  [-0.62, 0.32, 0.22],
  [-0.98, 1.1, 0.16],
];
const UPPER_PLATE: [Vec3, Vec3] = [
  [-0.96, 1.06, 0.16],
  [-1.86, 2.22, 0.14],
];
const BRIDGE: [Vec3, Vec3] = [
  [-1.8, 2.16, 0.14],
  [-2.3, 2.45, 0.16],
];

export function Laparoscopic({ scene, done, hidden }: WorldProps) {
  const anatomy = useSim((s) => s.anatomy);
  const offers = (id: string) => !hidden.includes(id);
  const cut = (guide: string) => done.includes(`cut:${guide}`);
  const cutAt = (guide: string) => {
    const path = scene.guides.find((g) => g.id === guide)!.path;
    return cut(guide) && 'at' in path ? path.at : undefined;
  };
  // Procedures without a step for it start with that part already done.
  const pulled = (guide: string) => anatomy || !offers(guide) || done.includes(`retract:${guide}`);
  const attached = (guide: string) => offers(guide) && !cut(guide);
  const freed = cut('last-bridge-line');
  const opened = !cut('peritoneum-line') ? 'no' : attached('posterior-peritoneum-line') ? 'front' : 'all';
  return (
    <>
      <Surroundings />
      <Liver scene={scene} />
      <Gallbladder scene={scene} freed={freed} raised={pulled('fundus-retract')}>
        {attached('lower-bed-line') && <Plate from={LOWER_PLATE[0]} to={LOWER_PLATE[1]} width={0.3} />}
        {attached('liver-bed-line') && <Plate from={UPPER_PLATE[0]} to={UPPER_PLATE[1]} width={0.34} />}
        {attached('last-bridge-line') && <Plate from={BRIDGE[0]} to={BRIDGE[1]} width={0.3} />}
      </Gallbladder>
      <Vessel
        scene={scene}
        id="main-bile-duct"
        cutAt={cutAt('main-bile-duct-line')}
        map={vesselMap(51, 8, 4)}
        {...DUCT}
      />
      <Vessel scene={scene} id="right-hepatic-artery" {...ARTERY} />
      <Vessel scene={scene} id="cystic-duct" cutAt={cutAt('cystic-duct-line')} radius={ductFlare} {...DUCT} />
      <Vessel scene={scene} id="cystic-artery" cutAt={cutAt('cystic-artery-line')} {...ARTERY} />
      <Peritoneum scene={scene} open={opened} />
      {!freed && pulled('fundus-retract') && <Grasper tip={FUNDUS} from={LEFT_HIGH} />}
      {!freed && pulled('neck-retract') && <Grasper tip={POUCH} from={LEFT_LOW} />}
      {done
        .filter((d) => d.startsWith('clip:'))
        .map((d) => (
          <Clip key={d} scene={scene} marker={d.slice('clip:'.length)} />
        ))}
    </>
  );
}

const FUNDUS: [number, number, number] = [-1.98, 1.74, 0.93];
const LEFT_HIGH: [number, number, number] = [-1, 0.12, 0.55];
const POUCH: [number, number, number] = [-1.02, 0.1, 0.78];
const LEFT_LOW: [number, number, number] = [-1, -0.42, 0.62];
