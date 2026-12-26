import type { Gesture, Procedure } from '../content/schema';

/**
 * Scenes as plain data (no Three.js), so the server can check that content only
 * points at nodes that exist. Coordinates: x right, y up, z towards the camera.
 */

export type Vec3 = [number, number, number];
export type View = Procedure['phases'][number]['view'];

/** Gestures done by dragging along a guide. */
export type TraceGesture = Extract<Gesture, 'cut' | 'suture' | 'retract'>;

export interface Layer {
  id: string;
  label: string;
  view: View;
}
export interface Structure {
  id: string;
  label: string;
  description: string;
  layer: string;
  /** Where its name is pinned. */
  anchor: Vec3;
}
export interface Tube {
  points: Vec3[];
  radius: number;
}
/** Clip point on a tube, `at` 0..1 along it. */
export interface Marker {
  id: string;
  label: string;
  tube: string;
  at: number;
}
/** Line to trace: across a tube, or free. */
export interface Guide {
  id: string;
  label: string;
  view: View;
  gestures: TraceGesture[];
  path: { tube: string; at: number } | { points: Vec3[] };
}
/** Spot to point out. Its label says where it is, not what it is. */
export interface Landmark {
  id: string;
  label: string;
  view: View;
  position: Vec3;
}
export interface Port {
  id: string;
  label: string;
  /** Shown instead of its number. */
  mark?: string;
  position: Vec3;
}
export interface SceneData {
  id: string;
  layers: Layer[];
  structures: Structure[];
  tubes: Record<string, Tube>;
  markers: Marker[];
  guides: Guide[];
  landmarks: Landmark[];
  ports: Port[];
}

const threePoints = (tube: string, label: string, prefix: string): Marker[] =>
  [0.24, 0.6, 0.78].map((at, i) => ({ id: `${prefix}-clip-${i + 1}`, label: `${label}, punto ${i + 1}`, tube, at }));

export const hepatobiliary: SceneData = {
  id: 'hepatobiliary',
  layers: [
    { id: 'skin', label: 'Pared abdominal', view: 'external' },
    { id: 'peritoneum', label: 'Peritoneo', view: 'laparoscopic' },
    { id: 'liver', label: 'Hígado', view: 'laparoscopic' },
    { id: 'gallbladder', label: 'Vesícula', view: 'laparoscopic' },
    { id: 'bile-ducts', label: 'Vía biliar', view: 'laparoscopic' },
    { id: 'arteries', label: 'Arterias', view: 'laparoscopic' },
  ],
  structures: [
    {
      id: 'abdomen',
      label: 'Abdomen',
      layer: 'skin',
      anchor: [1.2, 0.6, 0],
      description: 'Vista externa con el paciente en decúbito supino. Su derecha queda a la izquierda de la pantalla.',
    },
    {
      id: 'peritoneum',
      label: 'Peritoneo del triángulo',
      layer: 'peritoneum',
      anchor: [0.55, 0, 0.5],
      description: 'Hoja que recubre el triángulo hepatocístico y oculta el conducto y la arteria císticos.',
    },
    {
      id: 'liver',
      label: 'Hígado',
      layer: 'liver',
      anchor: [-0.2, 2.2, 0.5],
      description: 'Su borde inferior es el límite superior del triángulo hepatocístico.',
    },
    {
      id: 'rouviere-sulcus',
      label: 'Surco de Rouvière',
      layer: 'liver',
      anchor: [-2.75, 0.3, 0.3],
      description:
        'Hendidura del lóbulo hepático derecho, a la derecha del hilio. Es una referencia para disecar por encima de la vía biliar. No está en todas las personas.',
    },
    {
      id: 'gallbladder',
      label: 'Vesícula biliar',
      layer: 'gallbladder',
      anchor: [-1.6, 1.2, 0.95],
      description: 'Fondo, cuerpo y cuello. Está unida al lecho hepático.',
    },
    {
      id: 'cystic-duct',
      label: 'Conducto cístico',
      layer: 'bile-ducts',
      anchor: [0.35, -0.6, 0.36],
      description: 'Une la vesícula con la vía biliar principal. Es el límite inferior del triángulo hepatocístico.',
    },
    {
      id: 'main-bile-duct',
      label: 'Vía biliar principal',
      layer: 'bile-ducts',
      anchor: [1.6, 0.1, 0.1],
      description: 'Conducto hepático común por encima de la unión con el cístico y colédoco por debajo.',
    },
    {
      id: 'cystic-artery',
      label: 'Arteria cística',
      layer: 'arteries',
      anchor: [0.4, 0.47, 0.25],
      description: 'Suele nacer de la arteria hepática derecha y cruzar el triángulo. Sus variantes son frecuentes.',
    },
    {
      id: 'right-hepatic-artery',
      label: 'Arteria hepática derecha',
      layer: 'arteries',
      anchor: [2.3, -0.45, 0.1],
      description: 'Suele pasar por detrás del conducto hepático común antes de entrar al hígado.',
    },
  ],
  tubes: {
    'cystic-duct': {
      radius: 0.12,
      points: [
        [-0.62, -0.2, 0.25],
        [0, -0.55, 0.3],
        [0.8, -0.6, 0.2],
        [1.6, -0.95, -0.05],
      ],
    },
    'main-bile-duct': {
      radius: 0.2,
      points: [
        [1.05, 2.5, -1.3],
        [1.5, 0.95, -0.25],
        [1.62, -0.6, -0.1],
        [1.4, -4.2, -0.6],
      ],
    },
    'cystic-artery': {
      radius: 0.065,
      points: [
        [-0.86, 0.55, 0.42],
        [0.05, 0.45, 0.3],
        [0.9, 0.6, 0],
        [1.85, 0.72, -0.5],
      ],
    },
    'right-hepatic-artery': {
      radius: 0.1,
      points: [
        [3.3, -3.2, -0.5],
        [2.4, -0.7, 0.02],
        [1.78, 0.85, -0.58],
        [0.7, 2.2, -1.2],
      ],
    },
  },
  markers: [
    ...threePoints('cystic-duct', 'Conducto cístico', 'cystic-duct'),
    ...threePoints('cystic-artery', 'Arteria cística', 'cystic-artery'),
  ],
  guides: [
    {
      id: 'peritoneum-line',
      label: 'Peritoneo del triángulo',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: {
        points: [
          [-0.55, -0.45, 0.62],
          [-0.3, 0.1, 0.62],
          [-0.35, 0.75, 0.62],
        ],
      },
    },
    {
      id: 'posterior-peritoneum-line',
      label: 'Peritoneo posterior',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: {
        points: [
          [-0.95, -0.35, 0.8],
          [-0.55, -0.72, 0.7],
          [-0.05, -0.92, 0.6],
        ],
      },
    },
    {
      id: 'low-peritoneum-line',
      label: 'Peritoneo junto a la vía biliar',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: {
        points: [
          [1.05, -1.25, 0.5],
          [1.5, -1.4, 0.5],
          [1.95, -1.3, 0.5],
        ],
      },
    },
    {
      id: 'lower-bed-line',
      label: 'Tercio inferior de la vesícula',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: {
        points: [
          [-0.5, 0.35, 0.75],
          [-0.62, 0.7, 0.75],
          [-0.85, 1.02, 0.75],
        ],
      },
    },
    {
      id: 'last-bridge-line',
      label: 'Último puente del fondo',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: {
        points: [
          [-1.7, 2.1, 0.75],
          [-2.05, 2.32, 0.75],
          [-2.5, 2.3, 0.75],
        ],
      },
    },
    {
      id: 'fundus-retract',
      label: 'Fondo, hacia arriba y el hombro derecho',
      view: 'laparoscopic',
      gestures: ['retract'],
      path: {
        points: [
          [-2.5, 1.0, 0.9],
          [-2.4, 1.55, 0.9],
          [-2.1, 2.05, 0.9],
        ],
      },
    },
    {
      id: 'neck-retract',
      label: 'Infundíbulo, hacia fuera y abajo',
      view: 'laparoscopic',
      gestures: ['retract'],
      path: {
        points: [
          [-0.95, -0.05, 0.9],
          [-1.3, -0.3, 0.9],
          [-1.7, -0.5, 0.9],
        ],
      },
    },
    {
      id: 'neck-retract-up',
      label: 'Infundíbulo, hacia arriba',
      view: 'laparoscopic',
      gestures: ['retract'],
      path: {
        points: [
          [-0.72, 0.3, 0.9],
          [-0.62, 0.7, 0.9],
          [-0.6, 1.1, 0.9],
        ],
      },
    },
    {
      id: 'umbilical-incision',
      label: 'Incisión umbilical',
      view: 'external',
      gestures: ['cut'],
      path: {
        points: [
          [-0.32, -0.62, 0.06],
          [0, -0.78, 0.06],
          [0.32, -0.62, 0.06],
        ],
      },
    },
    {
      id: 'cystic-duct-line',
      label: 'Conducto cístico',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: { tube: 'cystic-duct', at: 0.42 },
    },
    {
      id: 'cystic-artery-line',
      label: 'Arteria cística',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: { tube: 'cystic-artery', at: 0.42 },
    },
    {
      id: 'main-bile-duct-line',
      label: 'Vía biliar principal',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: { tube: 'main-bile-duct', at: 0.3 },
    },
    {
      id: 'liver-bed-line',
      label: 'Lecho hepático',
      view: 'laparoscopic',
      gestures: ['cut'],
      path: {
        points: [
          [-0.75, 0.95, 0.75],
          [-1.3, 1.6, 0.8],
          [-1.95, 2.15, 0.7],
        ],
      },
    },
    {
      id: 'umbilical-line',
      label: 'Herida umbilical',
      view: 'external',
      gestures: ['suture'],
      path: {
        points: [
          [-0.32, -0.62, 0.06],
          [0, -0.78, 0.06],
          [0.32, -0.62, 0.06],
        ],
      },
    },
  ],
  landmarks: [
    {
      id: 'rouviere',
      label: 'Hendidura a la izquierda de la pantalla',
      view: 'laparoscopic',
      position: [-2.75, 0.3, 0.3],
    },
    {
      id: 'segment-four',
      label: 'Borde del hígado, a la derecha de la vesícula',
      view: 'laparoscopic',
      position: [0.15, 1.95, 0.6],
    },
    {
      id: 'lower-bowel',
      label: 'Asa inferior derecha de la pantalla',
      view: 'laparoscopic',
      position: [2.2, -1.65, 0.85],
    },
    {
      id: 'triangle-window',
      label: 'Espacio entre el conducto y la arteria',
      view: 'laparoscopic',
      position: [0.55, 0.02, 0.2],
    },
    {
      id: 'lower-plate',
      label: 'Unión del tercio inferior de la vesícula con el lecho',
      view: 'laparoscopic',
      position: [-0.55, 0.85, 0.6],
    },
    {
      id: 'neck-entry',
      label: 'Estructuras que llegan al cuello de la vesícula',
      view: 'laparoscopic',
      position: [-0.5, 0.12, 0.7],
    },
    {
      id: 'bed',
      label: 'Superficie del hígado detrás de la vesícula',
      view: 'laparoscopic',
      position: [-1.25, 1.75, 0.6],
    },
    { id: 'stumps', label: 'Extremos seccionados', view: 'laparoscopic', position: [0.35, -0.5, 0.5] },
  ],
  ports: [
    { id: 'port-umbilical', label: 'Puerto umbilical', position: [0, -0.78, 0] },
    { id: 'port-epigastric', label: 'Puerto epigástrico', position: [0.1, 1.9, 0.03] },
    { id: 'port-midclavicular', label: 'Puerto subcostal medioclavicular', position: [-1.15, 1.1, -0.05] },
    { id: 'port-axillary', label: 'Puerto subcostal axilar anterior', position: [-2.05, 0.35, -0.38] },
    { id: 'instrument-table', label: 'Mesa de instrumental', mark: 'M', position: [3.3, -0.7, 0.35] },
  ],
};

/** Every node a step can act on, with the actions it takes. */
function nodesOf(scene: SceneData): { id: string; view: View; actions: string[] }[] {
  return [
    ...scene.markers.map((m) => ({ id: m.id, view: 'laparoscopic' as const, actions: ['clip'] })),
    ...scene.guides.map((g) => ({ id: g.id, view: g.view, actions: g.gestures as string[] })),
    ...scene.landmarks.map((l) => ({ id: l.id, view: l.view, actions: ['identify'] })),
    ...scene.ports.map((x) => ({ id: x.id, view: 'external' as const, actions: ['select_instrument'] })),
  ];
}

/** Nodes of the scene that a procedure neither uses nor names as a decoy. */
export function hiddenNodes(p: Procedure): string[] {
  const offered = new Set([
    ...p.phases.flatMap((x) => x.steps.map((s) => s.target)),
    ...p.hazards.map((h) => h.target),
    ...p.decoys,
  ]);
  return nodesOf(scenes[p.scene])
    .map((n) => n.id)
    .filter((id) => !offered.has(id));
}

/** The scene as the controls see it, with only the nodes on offer. */
export function offeredScene(scene: SceneData, hidden: string[]): SceneData {
  const on = (n: { id: string }) => !hidden.includes(n.id);
  return {
    ...scene,
    markers: scene.markers.filter(on),
    guides: scene.guides.filter(on),
    landmarks: scene.landmarks.filter(on),
    ports: scene.ports.filter(on),
  };
}

export const scenes: Record<string, SceneData> = { [hepatobiliary.id]: hepatobiliary };

/** Problems in how a procedure refers to its scene; empty when it is fine. */
export function checkTargets(p: Procedure): string[] {
  const scene = scenes[p.scene];
  if (!scene) return [`unknown scene "${p.scene}"`];

  const nodes = nodesOf(scene);
  const viewOf = (type: string, target: string) => nodes.find((n) => n.id === target && n.actions.includes(type))?.view;

  const problems: string[] = [];
  for (const phase of p.phases) {
    for (const step of phase.steps) {
      if (!step.target || step.type === 'info' || step.type === 'decision') continue;
      const view = viewOf(step.type, step.target);
      if (!view) problems.push(`step "${step.id}": the scene has no "${step.target}" for ${step.type}`);
      else if (view !== phase.view)
        problems.push(`step "${step.id}": "${step.target}" is not in the ${phase.view} view`);
    }
  }
  for (const h of p.hazards) {
    if (!viewOf(h.action, h.target)) problems.push(`hazard "${h.id}": the scene has no "${h.target}" for ${h.action}`);
  }
  for (const id of p.decoys) {
    if (!nodes.some((n) => n.id === id)) problems.push(`decoy "${id}": the scene has no such node`);
  }
  return problems;
}
