import { coverage, dist, v, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import { applyToPoly, type FlapCaseDef, type FlapDesign, type FlapModel } from './types';

const WID = 18, DEP = 8;
const DEFECT: Vec2[] = [v(0, -WID / 2), v(DEP, -WID / 2), v(DEP, WID / 2), v(0, WID / 2)];
const APEX = v(-30, 0);
const TF = { kind: 'translate' as const, vec: v(DEP + 1, 0) };

const split = (m: Vec2[]): [Vec2, Vec2] => (m[0].y >= m[1].y ? [m[0], m[1]] : [m[1], m[0]]);

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const [t, b] = split(marks);
  return { incisions: [[t, APEX, b]], pieces: [{ id: 'isla', label: 'Isla en V', poly: [APEX, b, t], transform: TF }] };
}

function evaluate(marks: Vec2[]): EvalResult {
  const none = marks.length < 2;
  const [t, b] = none ? [APEX, APEX] : split(marks);
  const m = (x: number) => (none ? null : x);
  const armT = dist(t, APEX), armB = dist(b, APEX);
  const controls = [
    makeControl({ id: 'simetria', label: 'Simetría de los dos brazos', unit: 'mm', measured: m(Math.hypot(t.x - b.x, t.y + b.y)), target: 0, full: 1.5, zero: 8, area: 'Simetría del V', advice: 'Los dos extremos deben ser simétricos respecto del eje que pasa por el vértice y el defecto.' }),
    makeControl({ id: 'brazos', label: 'Brazos del V en el lado donante', unit: 'mm', measured: m(Math.max(0, Math.max(t.x, b.x))), target: 0, full: 0.5, zero: 6, area: 'Simetría del V', advice: 'Los brazos del V deben quedar en el lado donante (izquierda del defecto).' }),
    makeControl({ id: 'ancho', label: `Ancho de la base ≥ ${WID} mm`, unit: 'mm', measured: m(Math.abs(t.y - b.y)), target: WID, error: Math.max(0, WID - Math.abs(t.y - b.y)), full: 0.5, zero: 9, area: 'Dimensiones del V', advice: `La abertura del V debe ser al menos tan ancha como la base dibujada (${WID} mm).` }),
    makeControl({ id: 'brazos-long', label: 'Brazos de longitud parecida', unit: 'mm', measured: m(Math.abs(armT - armB)), target: 0, full: 1.5, zero: 8, area: 'Simetría del V', advice: 'Los dos brazos del V deben tener longitudes parecidas.' }),
  ];
  let closure = 0, detail = 'Sin diseño completo.';
  if (!none) {
    const d = design(marks)!;
    closure = coverage(DEFECT, [applyToPoly(d.pieces[0].poly, TF)]);
    detail = `La isla avanzada cubre ${Math.round(closure * 100)} % del defecto (por muestreo). No hay un ángulo apical correcto: solo se evalúan simetría, lado donante y ancho.`;
  }
  return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: detail };
}

export const vyModel: FlapModel = {
  id: 'v-y', defaultParams: {}, evaluationParams: {},
  caseDef(): FlapCaseDef {
    return {
      id: 'v-y', title: 'Colgajo V-Y',
      instruction: `El vértice del V está dado en el lado donante. Marca los dos extremos de la V, cerca del defecto: simétricos y con una abertura de al menos ${WID} mm.`,
      hint: 'Los dos extremos deben quedar espejados respecto del eje horizontal, hacia la izquierda del defecto y separados al menos por la base dibujada. La isla triangular avanza hacia el defecto.',
      markLabels: ['Extremo superior de la V', 'Extremo inferior de la V'], markCount: 2,
      defect: DEFECT,
      fixed: [{ id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto' }, { id: 'apice', kind: 'point', pts: [APEX], role: 'guide', label: 'Vértice del V (dado)' }],
      view: { cx: -10, cy: 0, half: 28 }, indicator: 'avance',
      closureHelp: 'Fracción del defecto cubierta por la isla triangular avanzada.',
    };
  },
  referenceMarks: () => [v(-1, 13), v(-1, -13)],
  design: (m) => design(m), evaluate: (m) => evaluate(m),
};
