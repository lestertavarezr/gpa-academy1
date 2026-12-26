import type { Gesture, Procedure } from '../content/schema';

/**
 * Scenes as plain data (no Three.js), so the server can check that content only
 * points at nodes that exist. Coordinates: x right, y up, z towards the camera.
 */

export type Vec3 = [number, number, number];
export type View = Procedure['phases'][number]['view'];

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
  gestures: Extract<Gesture, 'cut' | 'suture'>[];
  path: { tube: string; at: number } | { points: Vec3[] };
}
export interface Port {
  id: string;
  label: string;
  position: Vec3;
}
export interface SceneData {
  id: string;
  layers: Layer[];
  structures: Structure[];
  tubes: Record<string, Tube>;
  markers: Marker[];
  guides: Guide[];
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
  ports: [
    { id: 'port-umbilical', label: 'Puerto umbilical', position: [0, -0.78, 0] },
    { id: 'port-epigastric', label: 'Puerto epigástrico', position: [0.1, 1.9, 0.03] },
    { id: 'port-midclavicular', label: 'Puerto subcostal medioclavicular', position: [-1.15, 1.1, -0.05] },
    { id: 'port-axillary', label: 'Puerto subcostal axilar anterior', position: [-2.05, 0.35, -0.38] },
  ],
};

export const scenes: Record<string, SceneData> = { [hepatobiliary.id]: hepatobiliary };

/** Problems in how a procedure refers to its scene; empty when it is fine. */
export function checkTargets(p: Procedure): string[] {
  const scene = scenes[p.scene];
  if (!scene) return [`unknown scene "${p.scene}"`];

  const viewOf = (type: string, target: string): View | undefined => {
    if (type === 'clip') return scene.markers.some((m) => m.id === target) ? 'laparoscopic' : undefined;
    if (type === 'select_instrument') return scene.ports.some((x) => x.id === target) ? 'external' : undefined;
    return scene.guides.find((g) => g.id === target && (g.gestures as string[]).includes(type))?.view;
  };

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
  return problems;
}
