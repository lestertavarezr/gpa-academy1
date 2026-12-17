import { add, angleBetween, coverage, deg, dist, fromAngle, lineAngle, rad, rotate, scale, sub, v, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { Control, EvalResult } from '../common/types';
import { applyToPoly, SQ3, type FlapCaseDef, type FlapDesign, type FlapModel, type Transform } from './types';

const S = 20; // lado del rombo de práctica (mm de la figura)
const A = v((-S * SQ3) / 2, 0), B = v(0, S / 2), C = v((S * SQ3) / 2, 0), D = v(0, -S / 2);
const DEFECT: Vec2[] = [A, B, C, D];

/** Rotación (ángulo, pivote) que lleva el polígono `from` sobre `to` (como conjuntos de vértices). Elige la de menor giro. */
export function fitRotation(from: Vec2[], to: Vec2[]): Transform {
  let best: { angle: number; pivot: Vec2 } | null = null;
  for (const rev of [false, true]) {
    const f = rev ? [...from].reverse() : from;
    for (let j = 0; j < to.length; j++) {
      const e0 = sub(f[1], f[0]);
      const e1 = sub(to[(j + 1) % to.length], to[j]);
      let ang = Math.atan2(e1.y, e1.x) - Math.atan2(e0.y, e0.x);
      ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      const pivot = pivotFor(f[0], to[j], ang);
      if (!pivot) continue;
      const ok = f.every((p, i) => dist(rotate(p, ang, pivot), to[(j + i) % to.length]) < 1e-6);
      if (ok && (!best || Math.abs(ang) < Math.abs(best.angle))) best = { angle: ang, pivot };
    }
  }
  if (!best) throw new Error('fitRotation: figuras no congruentes');
  return { kind: 'rotate', pivot: best.pivot, angle: best.angle };
}

/** Pivote P tal que rotar p0 un ángulo `ang` alrededor de P da q0. */
export function pivotFor(p0: Vec2, q0: Vec2, ang: number): Vec2 | null {
  if (Math.abs(ang) < 1e-9) return null;
  const c = Math.cos(ang), s = Math.sin(ang);
  // (I - R) P = q0 - R p0
  const rx = c * p0.x - s * p0.y, ry = s * p0.x + c * p0.y;
  const bx = q0.x - rx, by = q0.y - ry;
  const a11 = 1 - c, a12 = s, a21 = -s, a22 = 1 - c;
  const det = a11 * a22 - a12 * a21;
  return { x: (bx * a22 - a12 * by) / det, y: (a11 * by - a21 * bx) / det };
}

interface Cand { end: Vec2; E: Vec2; F: Vec2; poly: Vec2[]; tf: Transform; ext: Vec2; parallel: Vec2 }

function buildCandidates(): Cand[] {
  const out: Cand[] = [];
  for (const [end, dir, limbs] of [[D, v(0, -1), [210, 330]], [B, v(0, 1), [30, 150]]] as const) {
    for (const a of limbs) {
      const E = add(end, scale(dir, S));
      const F = add(E, fromAngle(rad(a), S));
      const G = add(end, sub(F, E));
      const poly = [end, E, F, G];
      out.push({ end, E, F, poly, tf: fitRotation(poly, DEFECT), ext: dir, parallel: fromAngle(rad(a), 1) });
    }
  }
  return out;
}
const CANDS = buildCandidates();

function candControls(c: Cand, E: Vec2, F: Vec2): Control[] {
  const de = sub(E, c.end);
  const ef = sub(F, E);
  const diagErr = deg(angleBetween(de, c.ext));
  const turning = deg(angleBetween(de, ef));
  const par = deg(lineAngle(ef, c.parallel));
  return [
    makeControl({ id: 'diagonal', label: 'Segmento sobre la prolongación de la diagonal corta', unit: '°', measured: diagErr, target: 0, full: 6, zero: 30, area: 'Trazado de la diagonal', advice: 'El primer segmento debe quedar sobre la prolongación de la diagonal corta del rombo.' }),
    makeControl({ id: 'lado1', label: 'Longitud del primer segmento (= lado del rombo)', unit: 'mm', measured: dist(E, c.end), target: S, full: 1.5, zero: 7, area: 'Proporciones del rombo', advice: `El primer segmento debe medir igual que el lado del rombo (${S} mm en la figura).` }),
    makeControl({ id: 'lado2', label: 'Longitud de la segunda rama (= lado del rombo)', unit: 'mm', measured: dist(F, E), target: S, full: 1.5, zero: 7, area: 'Proporciones del rombo', advice: `La segunda rama debe medir igual que el lado del rombo (${S} mm en la figura).` }),
    makeControl({ id: 'angulo', label: 'Ángulo de la unión entre ambos segmentos', unit: '°', measured: turning, target: 60, full: 5, zero: 25, area: 'Ángulos del rombo', advice: 'El ángulo de giro en la unión debe ser de 60°.' }),
    makeControl({ id: 'paralela', label: 'Paralelismo de la segunda rama con un lado adyacente', unit: '°', measured: par, target: 0, full: 5, zero: 25, area: 'Ángulos del rombo', advice: 'La segunda rama debe ser paralela a un lado adyacente del rombo.' }),
  ];
}
const meanOf = (cs: Control[]) => cs.reduce((s, c) => s + c.score, 0) / cs.length;

function bestCand(marks: Vec2[]): Cand {
  let best = CANDS[0], bs = -1;
  for (const c of CANDS) {
    const s = marks.length >= 2 ? meanOf(candControls(c, marks[0], marks[1])) : -dist(marks[0] ?? c.E, c.E);
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const c = bestCand(marks);
  const [E, F] = marks;
  const G = add(c.end, sub(F, E));
  return {
    incisions: [[c.end, E, F]],
    pieces: [{ id: 'colgajo', label: 'Colgajo romboidal', poly: [c.end, E, F, G], transform: c.tf }],
  };
}

function evaluate(marks: Vec2[]): EvalResult {
  const c = bestCand(marks);
  const E = marks[0], F = marks[1];
  const controls = E && F ? candControls(c, E, F) : candControls(c, c.end, c.end).map((x) => ({ ...x, measured: null, score: 0, achieved: false, error: x.zero }));
  let closure = 0, detail = 'Sin diseño completo.';
  if (E && F) {
    const d = design(marks)!;
    closure = coverage(DEFECT, [applyToPoly(d.pieces[0].poly, d.pieces[0].transform)]);
    detail = `El colgajo transferido cubre ${Math.round(closure * 100)} % del rombo (cálculo por muestreo).`;
  }
  return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: detail };
}

function caseDef(): FlapCaseDef {
  return {
    id: 'limberg', title: 'Colgajo de Limberg',
    instruction: 'El defecto es un rombo de 60°/120°. Marca el extremo de la prolongación de la diagonal corta y la punta de la segunda rama.',
    hint: 'Prolonga la diagonal corta (de vértice obtuso a vértice obtuso) una longitud igual al lado; desde ese extremo traza una segunda rama del mismo largo, girada 60° y paralela a un lado adyacente. Cualquiera de las cuatro orientaciones es válida.',
    markLabels: ['Extremo de la diagonal corta prolongada', 'Punta de la segunda rama'], markCount: 2,
    defect: DEFECT,
    fixed: [
      { id: 'defecto', kind: 'poly', pts: DEFECT, role: 'defect', label: 'Defecto romboidal' },
      { id: 'diag', kind: 'line', pts: [B, D], role: 'guide', label: 'Diagonal corta' },
    ],
    view: { cx: 0, cy: -2, half: 40 },
    indicator: 'giro',
    closureHelp: 'Fracción del rombo cubierta por el colgajo tras la transferencia rígida.',
  };
}

export const limbergModel: FlapModel = {
  id: 'limberg', defaultParams: {}, evaluationParams: {},
  caseDef, design: (m) => design(m), evaluate: (m) => evaluate(m),
  referenceMarks: (_p, near) => {
    const c = near && near.length >= 2 ? bestCand(near) : CANDS[0];
    return [c.E, c.F];
  },
};
