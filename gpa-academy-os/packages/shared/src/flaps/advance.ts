import { angleBetween, coverage, deg, dist, v, sub, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import { applyToPoly, type FlapCaseDef, type FlapDesign, type FlapModel } from './types';

const DEPTH = 18, H = 14;
const DEFECT: Vec2[] = [v(0, -H / 2), v(DEPTH, -H / 2), v(DEPTH, H / 2), v(0, H / 2)];
const TOP = v(0, H / 2), BOT = v(0, -H / 2);
const TF = { kind: 'translate' as const, vec: v(DEPTH, 0) };

const split = (marks: Vec2[]): [Vec2, Vec2] => (marks[0].y >= marks[1].y ? [marks[0], marks[1]] : [marks[1], marks[0]]);

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const [t, b] = split(marks);
  return { incisions: [[TOP, t], [BOT, b]], pieces: [{ id: 'colgajo', label: 'Colgajo de avance', poly: [TOP, BOT, b, t], transform: TF }] };
}

function evaluate(marks: Vec2[]): EvalResult {
  if (marks.length < 2) {
    const e = (id: string, label: string, unit: string, target: number, area: string) => makeControl({ id, label, unit, measured: null, target, full: 1, zero: 2, advice: '', area });
    return { controls: [e('l1', 'Incisión superior', 'mm', DEPTH, 'Incisiones del avance'), e('l2', 'Incisión inferior', 'mm', DEPTH, 'Incisiones del avance'), e('sim', 'Semejanza de las incisiones', 'mm', 0, 'Incisiones del avance'), e('lado', 'Dirección hacia el lado donante', '°', 0, 'Incisiones del avance')], closure: 0, closureLabel: 'Defecto cubierto', closureDetail: 'Sin diseño completo.' };
  }
  const [t, b] = split(marks);
  const lt = dist(t, TOP), lb = dist(b, BOT);
  const donor = v(-1, 0);
  const dirErr = (deg(angleBetween(sub(t, TOP), donor)) + deg(angleBetween(sub(b, BOT), donor))) / 2;
  const controls = [
    makeControl({ id: 'l1', label: 'Longitud de la incisión superior (≥ profundidad)', unit: 'mm', measured: lt, target: DEPTH, error: Math.max(0, DEPTH - lt), full: 0.8, zero: 8, area: 'Incisiones del avance', advice: `La incisión superior debe ser al menos tan larga como la profundidad del rectángulo dibujado (${DEPTH} mm).` }),
    makeControl({ id: 'l2', label: 'Longitud de la incisión inferior (≥ profundidad)', unit: 'mm', measured: lb, target: DEPTH, error: Math.max(0, DEPTH - lb), full: 0.8, zero: 8, area: 'Incisiones del avance', advice: `La incisión inferior debe ser al menos tan larga como la profundidad del rectángulo dibujado (${DEPTH} mm).` }),
    makeControl({ id: 'sim', label: 'Semejanza entre ambas incisiones', unit: 'mm', measured: Math.abs(lt - lb), target: 0, full: 2, zero: 10, area: 'Incisiones del avance', advice: 'Las dos incisiones deben tener longitudes parecidas.' }),
    makeControl({ id: 'lado', label: 'Dirección hacia el lado donante', unit: '°', measured: dirErr, target: 0, full: 8, zero: 40, area: 'Incisiones del avance', advice: 'Las incisiones deben dirigirse hacia el lado donante, alejándose del defecto.' }),
  ];
  const d = design(marks)!;
  const closure = coverage(DEFECT, [applyToPoly(d.pieces[0].poly, d.pieces[0].transform)]);
  return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: `El colgajo avanzado ${DEPTH} mm cubre ${Math.round(closure * 100)} % del rectángulo (por muestreo).` };
}

export const advanceModel: FlapModel = {
  id: 'avance', defaultParams: {}, evaluationParams: {},
  caseDef(): FlapCaseDef {
    return {
      id: 'avance', title: 'Colgajo de avance',
      instruction: `Defecto rectangular de ${DEPTH} × ${H} mm. Marca los dos extremos libres de las incisiones, hacia el lado donante (izquierda).`,
      hint: `Prolonga los bordes superior e inferior del defecto hacia la izquierda, al menos ${DEPTH} mm y de longitud parecida. El rectángulo resultante se desliza ${DEPTH} mm hacia el defecto.`,
      markLabels: ['Extremo libre de la incisión superior', 'Extremo libre de la incisión inferior'], markCount: 2,
      defect: DEFECT,
      fixed: [{ id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto' }],
      view: { cx: -6, cy: 0, half: 28 }, indicator: 'avance',
      closureHelp: 'Fracción del rectángulo cubierta por el colgajo desplazado.',
    };
  },
  referenceMarks: () => [v(-20, H / 2), v(-20, -H / 2)],
  design: (m) => design(m), evaluate: (m) => evaluate(m),
};
