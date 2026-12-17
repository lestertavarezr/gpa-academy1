import { angleBetween, circlePoly, coverage, deg, dist, norm, scale, sub, v, add, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import { applyToPoly, type FlapCaseDef, type FlapDesign, type FlapModel, type Transform } from './types';

const RD = 12, RL = 14, STEP = 17;
const O = v(0, 0);
const DEFECT = circlePoly(O, RD, 48);

const tfFor = (c: Vec2): Transform => ({ kind: 'translate', vec: scale(norm(sub(O, c)), STEP) });

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  return {
    incisions: marks.map((c) => { const p = circlePoly(c, RL, 40); return [...p, p[0]]; }),
    pieces: marks.map((c, i) => ({ id: `lobulo-${i + 1}`, label: `Lóbulo ${i + 1}`, poly: circlePoly(c, RL, 40), transform: tfFor(c) })),
  };
}

function evaluate(marks: Vec2[]): EvalResult {
  const none = marks.length < 2;
  const [a, b] = none ? [O, O] : marks;
  const m = (x: number) => (none ? null : x);
  const controls = [
    makeControl({ id: 'fuera1', label: 'Lóbulo 1 fuera del círculo', unit: 'mm', measured: m(dist(a, O)), target: RD, error: Math.max(0, RD - dist(a, O)), full: 0.5, zero: 8, area: 'Posición de los lóbulos', advice: `El centro del lóbulo 1 debe quedar fuera del círculo del defecto (más allá de ${RD} mm).` }),
    makeControl({ id: 'fuera2', label: 'Lóbulo 2 fuera del círculo', unit: 'mm', measured: m(dist(b, O)), target: RD, error: Math.max(0, RD - dist(b, O)), full: 0.5, zero: 8, area: 'Posición de los lóbulos', advice: `El centro del lóbulo 2 debe quedar fuera del círculo del defecto (más allá de ${RD} mm).` }),
    makeControl({ id: 'enfrentados', label: 'Lóbulos enfrentados (180°)', unit: '°', measured: m(deg(angleBetween(sub(a, O), sub(b, O)))), target: 180, full: 8, zero: 40, area: 'Posición de los lóbulos', advice: 'Los dos lóbulos deben quedar enfrentados, en lados opuestos del defecto.' }),
    makeControl({ id: 'distancia', label: 'Distancias al centro parecidas', unit: 'mm', measured: m(Math.abs(dist(a, O) - dist(b, O))), target: 0, full: 2, zero: 10, area: 'Posición de los lóbulos', advice: 'Los dos lóbulos deben estar a distancias parecidas del centro del defecto.' }),
  ];
  let closure = 0, detail = 'Sin diseño completo.';
  if (!none) {
    const d = design(marks)!;
    closure = coverage(DEFECT, d.pieces.map((p) => applyToPoly(p.poly, p.transform)));
    detail = `La unión de los dos lóbulos trasladados ${STEP} mm cubre ${Math.round(closure * 100)} % del defecto (por muestreo). Radio de lóbulo ${RL} mm y de defecto ${RD} mm: valores de la figura, solo para que la unión cubra.`;
  }
  return { controls, closure, closureLabel: 'Defecto cubierto (unión)', closureDetail: detail };
}

export const ozModel: FlapModel = {
  id: 'o-z', defaultParams: {}, evaluationParams: {},
  caseDef(): FlapCaseDef {
    return {
      id: 'o-z', title: 'Plastia O-Z',
      instruction: `Defecto circular de radio ${RD} mm. Marca los centros de dos lóbulos (radio ${RL} mm) fuera del círculo, enfrentados y a distancia similar.`,
      hint: `Coloca un lóbulo a cada lado del defecto, en la misma recta, a la misma distancia. Cada lóbulo se traslada ${STEP} mm hacia el centro; se acepta la unión de ambos.`,
      markLabels: ['Centro del lóbulo 1', 'Centro del lóbulo 2'], markCount: 2,
      defect: DEFECT,
      fixed: [{ id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto' }],
      view: { cx: 0, cy: 0, half: 36 }, indicator: 'desplazamiento',
      closureHelp: 'Fracción del defecto cubierta por la unión de los dos lóbulos trasladados.',
    };
  },
  referenceMarks: () => [v(-STEP, 0), v(STEP, 0)],
  design: (m) => design(m), evaluate: (m) => evaluate(m),
};
void add;
