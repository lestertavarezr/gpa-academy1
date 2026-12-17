import { angleBetween, add, coverage, deg, dist, sub, v, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import { applyToPoly, type FlapCaseDef, type FlapDesign, type FlapModel } from './types';

const W = 18, LEN = 24;
const P = v(0, 0);
const DEFECT: Vec2[] = [v(0, 0), v(LEN, 0), v(LEN, W), v(0, W)];
const TF = { kind: 'rotate' as const, pivot: P, angle: -Math.PI / 2 };

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const [B, T] = marks;
  const T2 = add(P, sub(T, B));
  return { incisions: [[P, B, T, T2]], pieces: [{ id: 'colgajo', label: 'Colgajo de transposición', poly: [P, B, T, T2], transform: TF }] };
}

function evaluate(marks: Vec2[]): EvalResult {
  const none = marks.length < 2;
  const [B, T] = none ? [P, P] : marks;
  const m = (x: number) => (none ? null : x);
  const controls = [
    makeControl({ id: 'base', label: `Ancho de la base (${W} mm)`, unit: 'mm', measured: m(dist(B, P)), target: W, full: 1.5, zero: 7, area: 'Dimensiones del colgajo', advice: `La base debe medir ${W} mm (ancho del rectángulo de la figura).` }),
    makeControl({ id: 'largo', label: `Largo del colgajo (${LEN} mm)`, unit: 'mm', measured: m(dist(T, B)), target: LEN, full: 1.5, zero: 8, area: 'Dimensiones del colgajo', advice: `El colgajo debe medir ${LEN} mm de largo (figura de práctica).` }),
    makeControl({ id: 'recto', label: 'Ángulo recto entre base y largo', unit: '°', measured: m(deg(angleBetween(sub(B, P), sub(T, B)))), target: 90, full: 6, zero: 30, area: 'Dimensiones del colgajo', advice: 'La base y el borde largo deben formar un ángulo recto.' }),
  ];
  let closure = 0, detail = 'Sin diseño completo.';
  if (!none) {
    const d = design(marks)!;
    closure = coverage(DEFECT, [applyToPoly(d.pieces[0].poly, TF)]);
    detail = `El colgajo girado 90° cubre ${Math.round(closure * 100)} % del rectángulo de ${LEN} × ${W} mm (por muestreo).`;
  }
  return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: detail };
}

export const transpositionModel: FlapModel = {
  id: 'transposicion', defaultParams: {}, evaluationParams: {},
  caseDef(): FlapCaseDef {
    return {
      id: 'transposicion', title: 'Colgajo de transposición',
      instruction: `Defecto rectangular de ${LEN} × ${W} mm con pivote en la esquina. Marca el extremo de la base y la punta del colgajo (rectángulo de ${LEN} × ${W} mm, giro de 90°).`,
      hint: `La base parte del pivote y mide ${W} mm hacia la izquierda; desde su extremo, el colgajo sube ${LEN} mm en ángulo recto. Gira 90° en sentido horario alrededor del pivote.`,
      markLabels: ['Extremo de la base', 'Punta del colgajo'], markCount: 2,
      defect: DEFECT,
      fixed: [{ id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto' }, { id: 'pivote', kind: 'point', pts: [P], role: 'pivot', label: 'Pivote' }],
      view: { cx: 3, cy: 12, half: 28 }, indicator: 'giro',
      closureHelp: 'Fracción del rectángulo cubierta por el colgajo girado 90°.',
    };
  },
  referenceMarks: () => [v(-W, 0), v(-W, LEN)],
  design: (m) => design(m), evaluate: (m) => evaluate(m),
};
