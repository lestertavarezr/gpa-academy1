import { angleBetween, cross, deg, dist, fromAngle, lineAngle, mid, rad, sub, v, add, scale, type Vec2 } from '../geometry/math';
import { bandScore, makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import type { FlapCaseDef, FlapDesign, FlapModel, FlapParams } from './types';

const L = 20;
const P = v(-L / 2, 0), Q = v(L / 2, 0);
const O = mid(P, Q);

/** Factor de alargamiento derivado: distancia entre puntas / longitud del eje = √(5 − 4 cos θ). */
export const zFactor = (angleDeg: number): number => Math.sqrt(5 - 4 * Math.cos(rad(angleDeg)));
const ang = (p: FlapParams) => p.angle ?? 60;

function assign(marks: Vec2[]): [Vec2, Vec2] {
  const [a, b] = marks;
  return dist(a, P) + dist(b, Q) <= dist(a, Q) + dist(b, P) ? [a, b] : [b, a];
}

function refTips(theta: number, mirror = false): [Vec2, Vec2] {
  const s = mirror ? -1 : 1;
  const tp = add(P, v(L * Math.cos(rad(theta)), s * L * Math.sin(rad(theta))));
  const tq = add(Q, v(-L * Math.cos(rad(theta)), -s * L * Math.sin(rad(theta))));
  return [tp, tq];
}

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const [tp, tq] = assign(marks);
  const tf = { kind: 'rotate' as const, pivot: O, angle: Math.PI };
  return {
    incisions: [[tp, P, Q, tq]],
    pieces: [
      { id: 'tri-1', label: 'Triángulo superior', poly: [P, Q, tp], transform: tf },
      { id: 'tri-2', label: 'Triángulo inferior', poly: [Q, P, tq], transform: tf },
    ],
  };
}

function evaluate(marks: Vec2[], p: FlapParams): EvalResult {
  const theta = ang(p);
  if (marks.length < 2) {
    const empty = (id: string, label: string, unit: string, target: number, advice: string, area: string) => makeControl({ id, label, unit, measured: null, target, full: 1, zero: 2, advice, area });
    return {
      controls: [
        empty('limbP', 'Longitud de la rama 1', 'mm', L, '', 'Proporciones de la Z'),
        empty('limbQ', 'Longitud de la rama 2', 'mm', L, '', 'Proporciones de la Z'),
        empty('angP', 'Ángulo de la rama 1', '°', theta, '', 'Ángulos de la Z'),
        empty('angQ', 'Ángulo de la rama 2', '°', theta, '', 'Ángulos de la Z'),
        empty('par', 'Paralelismo de las ramas', '°', 0, '', 'Ángulos de la Z'),
        empty('lados', 'Ramas en lados opuestos del eje', '', 1, '', 'Trazado de la Z'),
      ],
      closure: 0, closureLabel: 'Factor de alargamiento', closureDetail: 'Sin diseño completo.',
    };
  }
  const [tp, tq] = assign(marks);
  const axis = sub(Q, P);
  const limbP = sub(tp, P), limbQ = sub(tq, Q);
  const opposite = cross(axis, limbP) * cross(axis, limbQ) < 0 ? 1 : 0;
  const controls = [
    makeControl({ id: 'limbP', label: 'Longitud de la rama 1 (= eje)', unit: 'mm', measured: dist(tp, P), target: L, full: 1.5, zero: 7, area: 'Proporciones de la Z', advice: `La rama 1 debe medir igual que el eje (${L} mm en la figura).` }),
    makeControl({ id: 'limbQ', label: 'Longitud de la rama 2 (= eje)', unit: 'mm', measured: dist(tq, Q), target: L, full: 1.5, zero: 7, area: 'Proporciones de la Z', advice: `La rama 2 debe medir igual que el eje (${L} mm en la figura).` }),
    makeControl({ id: 'angP', label: `Ángulo de la rama 1 con el eje (caso ${theta}°)`, unit: '°', measured: deg(angleBetween(axis, limbP)), target: theta, full: 5, zero: 22, area: 'Ángulos de la Z', advice: `La rama 1 debe formar ${theta}° con el eje.` }),
    makeControl({ id: 'angQ', label: `Ángulo de la rama 2 con el eje (caso ${theta}°)`, unit: '°', measured: deg(angleBetween(sub(P, Q), limbQ)), target: theta, full: 5, zero: 22, area: 'Ángulos de la Z', advice: `La rama 2 debe formar ${theta}° con el eje.` }),
    makeControl({ id: 'par', label: 'Paralelismo de las dos ramas', unit: '°', measured: deg(lineAngle(limbP, limbQ)), target: 0, full: 5, zero: 25, area: 'Ángulos de la Z', advice: 'Las dos ramas deben ser paralelas entre sí.' }),
    makeControl({ id: 'lados', label: 'Ramas en lados opuestos del eje', unit: '', measured: opposite, target: 1, full: 0, zero: 1, area: 'Trazado de la Z', advice: 'Las dos ramas deben quedar en lados opuestos del eje, formando una Z o una S.' }),
  ];
  const factor = dist(tp, tq) / L;
  const ref = zFactor(theta);
  const closure = bandScore(Math.abs(factor - ref), 0.06, 0.6);
  return {
    controls, closure, closureLabel: 'Factor de alargamiento',
    closureDetail: `Distancia entre puntas / eje = ${factor.toFixed(2)} (derivado del ángulo del caso: ${ref.toFixed(2)} a ${theta}°). La Z no cubre un área: este número es un cociente geométrico de la figura, no una medición de tejido.`,
  };
}

export const zplastyModel: FlapModel = {
  id: 'z-plastia', defaultParams: { angle: 60 }, evaluationParams: { angle: 60 },
  caseDef(p): FlapCaseDef {
    const theta = ang(p);
    return {
      id: 'z-plastia', title: 'Z-plastia',
      instruction: `El eje es la cicatriz de ${L} mm. Marca las dos puntas de las ramas: iguales al eje, paralelas, en lados opuestos y a ${theta}° del eje.`,
      hint: `Desde cada extremo del eje traza una rama de ${L} mm a ${theta}° del eje, una por arriba y otra por abajo, de modo que sean paralelas. Gira los dos triángulos 180° alrededor del centro del eje.`,
      markLabels: ['Punta de la rama 1', 'Punta de la rama 2'], markCount: 2,
      defect: [],
      fixed: [{ id: 'eje', kind: 'line', pts: [P, Q], role: 'guide', label: 'Eje (cicatriz)' }, { id: 'centro', kind: 'point', pts: [O], role: 'pivot', label: 'Centro del eje' }],
      view: { cx: 0, cy: 0, half: 26 }, paramChoices: { angle: [30, 45, 60] }, indicator: 'giro',
      closureHelp: 'Cociente entre la distancia de las puntas y el eje; se compara con el factor derivado del ángulo.',
    };
  },
  referenceMarks(p, near) {
    const theta = ang(p);
    const a = refTips(theta), b = refTips(theta, true);
    if (near && near.length >= 2) {
      const d = (t: [Vec2, Vec2]) => { const [x, y] = assign(near); return dist(x, t[0]) + dist(y, t[1]); };
      return d(a) <= d(b) ? a : b;
    }
    return a;
  },
  design: (m) => design(m),
  evaluate,
};
void scale;
