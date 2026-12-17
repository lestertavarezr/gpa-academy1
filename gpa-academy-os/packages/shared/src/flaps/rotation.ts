import { angleOf, coverage, deg, dist, fromAngle, add, sub, v, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import type { FlapCaseDef, FlapDesign, FlapModel } from './types';

const R = 16;
const PIVOT = v(0, 0), C = v(0, R);
const DEFECT: Vec2[] = [PIVOT, v(R, 0), C];
const A_REF = v(-R, 0);
const SWING = -Math.PI / 2;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const [P, A] = marks;
  const a0 = angleOf(sub(C, P));
  const sweep = wrap(angleOf(sub(A, P)) - a0);
  const r0 = dist(P, C), r1 = dist(P, A);
  const arc: Vec2[] = [];
  const n = 20;
  for (let i = 0; i <= n; i++) arc.push(add(P, fromAngle(a0 + (sweep * i) / n, r0 + ((r1 - r0) * i) / n)));
  return {
    incisions: [arc],
    pieces: [{ id: 'colgajo', label: 'Colgajo de rotación', poly: [P, ...arc], transform: { kind: 'rotate', pivot: P, angle: SWING } }],
  };
}

function evaluate(marks: Vec2[]): EvalResult {
  const none = marks.length < 2;
  const [P, A] = none ? [PIVOT, PIVOT] : marks;
  const swing = none ? 0 : deg(wrap(angleOf(sub(A, P)) - angleOf(sub(C, P))));
  const m = (v0: number) => (none ? null : v0);
  const controls = [
    makeControl({ id: 'pivote', label: 'Pivote en el ángulo recto del triángulo', unit: 'mm', measured: m(dist(P, PIVOT)), target: 0, full: 2, zero: 9, area: 'Pivote y arco', advice: 'El pivote debe quedar en el ángulo recto del triángulo de práctica.' }),
    makeControl({ id: 'radio', label: 'Radio constante del arco', unit: 'mm', measured: m(Math.abs(dist(P, A) - dist(P, C))), target: 0, full: 1.5, zero: 8, area: 'Pivote y arco', advice: 'El extremo del arco debe estar a la misma distancia del pivote que el borde del defecto (radio constante).' }),
    makeControl({ id: 'giro', label: 'Giro del arco (antihorario, 90°)', unit: '°', measured: m(swing), target: 90, full: 6, zero: 30, area: 'Ángulos de rotación', advice: 'El arco debe barrer 90° alrededor del pivote, en sentido antihorario.' }),
  ];
  let closure = 0, detail = 'Sin diseño completo.';
  if (!none) {
    const d = design(marks)!;
    const t = d.pieces[0].transform;
    const moved = d.pieces[0].poly.map((p) => (t.kind === 'rotate' ? add(t.pivot, rotateVec(sub(p, t.pivot), t.angle)) : p));
    closure = coverage(DEFECT, [moved]);
    detail = `El colgajo girado 90° cubre ${Math.round(closure * 100)} % del triángulo (por muestreo).`;
  }
  return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: detail };
}
function rotateVec(p: Vec2, a: number): Vec2 { const c = Math.cos(a), s = Math.sin(a); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; }

export const rotationModel: FlapModel = {
  id: 'rotacion', defaultParams: {}, evaluationParams: {},
  caseDef(): FlapCaseDef {
    return {
      id: 'rotacion', title: 'Colgajo de rotación',
      instruction: `Defecto triangular con ángulo recto. Marca el pivote y el extremo del arco (radio ${R} mm, giro de 90°).`,
      hint: `Coloca el pivote en el ángulo recto del triángulo. Desde el vértice superior del defecto traza un arco de radio constante, ${R} mm, que barra 90° en sentido antihorario hasta el extremo.`,
      markLabels: ['Pivote', 'Extremo del arco'], markCount: 2,
      defect: DEFECT,
      fixed: [{ id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto triangular' }, { id: 'vertice', kind: 'point', pts: [C], role: 'guide', label: 'Inicio del arco' }],
      view: { cx: -4, cy: 6, half: 26 }, indicator: 'giro',
      closureHelp: 'Fracción del triángulo cubierta por el colgajo girado 90°.',
    };
  },
  referenceMarks: () => [PIVOT, A_REF],
  design: (m) => design(m), evaluate: (m) => evaluate(m),
};
