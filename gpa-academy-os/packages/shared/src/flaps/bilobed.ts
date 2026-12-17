import { add, angleBetween, circlePoly, coverage, deg, dist, fromAngle, rad, sub, v, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import type { FlapCaseDef, FlapDesign, FlapModel, Transform } from './types';
import { applyToPoly } from './types';

const RD = 6, R = 20;
/** Lóbulo primario del tamaño del defecto y secundario al 75 % del primario (la referencia da 50–100 %). */
const RL1 = RD, RL2 = RD * 0.75;
const C0 = v(0, 0), PIV = v(0, -R);
const DEFECT = circlePoly(C0, RD, 40);

const lobeRef = (sign: 1 | -1) => [add(PIV, fromAngle(rad(90 + sign * 45), R)), add(PIV, fromAngle(rad(90 + sign * 90), R))] as const;

function sideOf(marks: Vec2[]): 1 | -1 {
  // lóbulo a la izquierda (+) o a la derecha (−) del eje defecto-pivote
  return marks[0].x <= 0 ? 1 : -1;
}

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const s = sideOf(marks);
  const tf: Transform = { kind: 'rotate', pivot: PIV, angle: rad(-s * 45) };
  return {
    incisions: [circlePoly(marks[0], RL1, 36).concat([circlePoly(marks[0], RL1, 36)[0]]), circlePoly(marks[1], RL2, 36).concat([circlePoly(marks[1], RL2, 36)[0]])],
    pieces: [
      { id: 'lobulo-1', label: 'Lóbulo primario', poly: circlePoly(marks[0], RL1, 36), transform: tf },
      { id: 'lobulo-2', label: 'Lóbulo secundario', poly: circlePoly(marks[1], RL2, 36), transform: tf },
    ],
  };
}

function evaluate(marks: Vec2[]): EvalResult {
  const none = marks.length < 2;
  const [L1, L2] = none ? [C0, C0] : marks;
  const m = (x: number) => (none ? null : x);
  const s = none ? 1 : sideOf(marks);
  const a1 = deg(angleBetween(sub(C0, PIV), sub(L1, PIV)));
  const a2 = deg(angleBetween(sub(L1, PIV), sub(L2, PIV)));
  const controls = [
    makeControl({ id: 'arco1', label: 'Lóbulo primario a radio constante del pivote', unit: 'mm', measured: m(Math.abs(dist(L1, PIV) - R)), target: 0, full: 1.5, zero: 7, area: 'Arcos del bilobulado', advice: `El centro del lóbulo primario debe estar a ${R} mm del pivote, igual que el defecto.` }),
    makeControl({ id: 'arco2', label: 'Lóbulo secundario a radio constante del pivote', unit: 'mm', measured: m(Math.abs(dist(L2, PIV) - R)), target: 0, full: 1.5, zero: 7, area: 'Arcos del bilobulado', advice: `El centro del lóbulo secundario debe estar a ${R} mm del pivote.` }),
    makeControl({ id: 'ang1', label: 'Primer arco de 45° (Zitelli 1989)', unit: '°', measured: m(a1), target: 45, full: 6, zero: 25, area: 'Ángulos del bilobulado', advice: 'El lóbulo primario debe quedar a 45° del defecto, medidos desde el pivote.' }),
    makeControl({ id: 'ang2', label: 'Segundo arco de 45° (Zitelli 1989)', unit: '°', measured: m(a2), target: 45, full: 6, zero: 25, area: 'Ángulos del bilobulado', advice: 'El lóbulo secundario debe quedar a otros 45° del primario, medidos desde el pivote.' }),
  ];
  let closure = 0, detail = 'Sin diseño completo.';
  if (!none) {
    const d = design(marks)!;
    closure = coverage(DEFECT, [applyToPoly(d.pieces[0].poly, d.pieces[0].transform)]);
    detail = `El lóbulo primario girado ${s > 0 ? '45° horario' : '45° antihorario'} cubre ${Math.round(closure * 100)} % del defecto. El lóbulo primario tiene el diámetro del defecto (${RL1 * 2} mm) y el secundario el 75 % (${RL2 * 2} mm).`;
  }
  return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: detail };
}

export const bilobedModel: FlapModel = {
  id: 'bilobulado', defaultParams: {}, evaluationParams: {},
  caseDef(): FlapCaseDef {
    return {
      id: 'bilobulado', title: 'Colgajo bilobulado',
      instruction: `Defecto circular (radio ${RD} mm) y pivote dado. Marca el centro de cada lóbulo: ambos a ${R} mm del pivote, 45° y otros 45°.`,
      hint: `Con el pivote como centro y radio ${R} mm, el primer lóbulo queda a 45° del defecto y el segundo a 45° del primero, hacia el mismo lado. El lóbulo primario tiene el mismo radio que el defecto (${RL1} mm) y el secundario el 75 % (${RL2} mm).`,
      markLabels: ['Centro del lóbulo primario', 'Centro del lóbulo secundario'], markCount: 2,
      defect: DEFECT,
      fixed: [{ id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto' }, { id: 'pivote', kind: 'point', pts: [PIV], role: 'pivot', label: 'Pivote' }],
      view: { cx: -6, cy: -8, half: 28 }, indicator: 'giro',
      closureHelp: 'Fracción del defecto cubierta por el lóbulo primario girado 45°.',
    };
  },
  referenceMarks: (_p, near) => {
    const sign: 1 | -1 = near && near.length >= 1 && near[0].x > 0 ? -1 : 1;
    const [a, b] = lobeRef(sign);
    return [a, b];
  },
  design: (m) => design(m), evaluate: (m) => evaluate(m),
};
