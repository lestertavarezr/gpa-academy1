import { angleBetween, cross, deg, dist, fromAngle, lineAngle, mid, rad, sub, v, add, scale, type Vec2 } from '../geometry/math';
import { bandScore, makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import { applyTransform, type FlapCaseDef, type FlapDesign, type FlapModel, type FlapParams } from './types';

const L = 20;
const P = v(-L / 2, 0), Q = v(L / 2, 0);
const O = mid(P, Q);

/** Factor de alargamiento derivado: distancia entre puntas / longitud del eje = √(5 − 4 cos θ). */
export const zFactor = (angleDeg: number): number => Math.sqrt(5 - 4 * Math.cos(rad(angleDeg)));
const ang = (p: FlapParams) => p.angle ?? 60;

function assign(marks: Vec2[]): [Vec2, Vec2] {
  const [a, b] = marks;
  // Cada punta está a una distancia L (la del eje) de su propio extremo; con ángulos pequeños la punta de una rama queda más cerca
  // del extremo opuesto, así que no basta con elegir el extremo más cercano.
  const c1 = Math.abs(dist(a, P) - L) + Math.abs(dist(b, Q) - L), c2 = Math.abs(dist(a, Q) - L) + Math.abs(dist(b, P) - L);
  return c1 <= c2 ? [a, b] : [b, a];
}

function refTips(theta: number, mirror = false): [Vec2, Vec2] {
  const s = mirror ? -1 : 1;
  const tp = add(P, v(L * Math.cos(rad(theta)), s * L * Math.sin(rad(theta))));
  const tq = add(Q, v(-L * Math.cos(rad(theta)), -s * L * Math.sin(rad(theta))));
  return [tp, tq];
}

/**
 * Transposición ideal de una Z con ramas iguales al eje (L) a θ°, en la orientación de la figura de referencia
 * (la rama del extremo P baja a la derecha y la del extremo Q sube a la izquierda).
 *
 * Cada colgajo es el triángulo entre el eje y una rama; su borde libre es la «bisagra» (el lado no cortado). Al transponer, la rama de
 * un colgajo queda suturada a la del otro (el eje nuevo) y el borde del eje de cada colgajo queda frente a la rama de la piel vecina.
 * La posición final sale de exigir que (1) los dos triángulos queden unidos por sus ramas, (2) formen un paralelogramo igual al
 * original y (3) su diagonal larga quede sobre la dirección del eje original. Resultado: cada colgajo es un giro rígido de
 * α (−30° a 60°) alrededor de un punto fuera del colgajo; la diagonal larga (= L·√(5 − 4 cos θ)) es el eje alargado y el eje nuevo
 * (las dos ramas unidas) mide L y queda casi perpendicular al original (exactamente a 60°).
 */
export function zTransposition(theta: number): { angle: number; centerQ: Vec2; final: { lf: Vec2; tUp: Vec2; bDown: Vec2 } } {
  const t = rad(theta);
  const tU = add(Q, v(-L * Math.cos(t), L * Math.sin(t)));
  const h2 = 2 * L * L * (1 - Math.cos(t));
  const d = (L / 2) * zFactor(theta);
  const a = (h2 - L * L) / (4 * d);
  const b = Math.sqrt(Math.max(0, (L * L) / 4 - a * a));
  const lf = v(-d, 0), tUp = v(a, b), bDown = v(-a, -b);
  const angle = Math.atan2(tUp.y - lf.y, tUp.x - lf.x) - Math.atan2(tU.y - P.y, tU.x - P.x);
  // Centro del giro: Lf = c + R(P − c)  →  c = (I − R)⁻¹ (Lf − R·P)
  const c = Math.cos(angle), s = Math.sin(angle);
  const rx = c * P.x - s * P.y, ry = s * P.x + c * P.y;
  const wx = lf.x - rx, wy = lf.y - ry, det = 2 - 2 * c;
  const centerQ = v(((1 - c) * wx - s * wy) / det, (s * wx + (1 - c) * wy) / det);
  return { angle, centerQ, final: { lf, tUp, bDown } };
}

/** Ángulo (grados) de cada rama con el eje, a partir de las marcas. */
function measuredTheta(tp: Vec2, tq: Vec2): number {
  const a = deg(angleBetween(sub(Q, P), sub(tp, P))), b = deg(angleBetween(sub(P, Q), sub(tq, Q)));
  return Math.min(85, Math.max(15, (a + b) / 2));
}

function arcOf(center: Vec2, from: number, to: number, r: number): Vec2[] {
  return Array.from({ length: 17 }, (_, i) => { const t = from + ((to - from) * i) / 16; return v(center.x + r * Math.cos(t), center.y + r * Math.sin(t)); });
}

function design(marks: Vec2[]): FlapDesign | null {
  if (marks.length < 2) return null;
  const [tp, tq] = assign(marks);
  // Orientación: s = −1 si la rama del extremo P baja (figura de referencia) y +1 si sube (imagen en espejo, una S).
  const s = tp.y > 0 ? 1 : -1;
  const th = measuredTheta(tp, tq);
  const T = zTransposition(th);
  const mir = (p: Vec2): Vec2 => (s > 0 ? v(p.x, -p.y) : p);
  const ang = s > 0 ? -T.angle : T.angle;
  // Colgajo de la rama de P: giro alrededor de −c; colgajo de la rama de Q: alrededor de c (por simetría central).
  const tfP = { kind: 'rotate' as const, pivot: mir(scale(T.centerQ, -1)), angle: ang };
  const tfQ = { kind: 'rotate' as const, pivot: mir(T.centerQ), angle: ang };
  const upperIsP = tp.y > tq.y;
  const mk = (id: string, poly: Vec2[], tf: typeof tfP, upper: boolean) => ({
    id, label: upper ? 'Colgajo A (superior)' : 'Colgajo B (inferior)', poly, transform: tf,
    tag: upper ? 'A' : 'B', tint: upper ? '#27b0c4' : '#e0a82e',
  });
  const tri1 = mk('tri-1', [P, Q, tp], tfP, upperIsP);
  const tri2 = mk('tri-2', [Q, P, tq], tfQ, !upperIsP);
  const rp = 0.3 * L, rq = 0.3 * L;
  const aP = Math.atan2(tp.y - P.y, tp.x - P.x), aQ = Math.atan2(tq.y - Q.y, tq.x - Q.x);
  const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
  const aQw = Math.PI + wrap(aQ - Math.PI);
  const arcP = arcOf(P, 0, aP, rp), arcQ = arcOf(Q, Math.PI, aQw, rq);
  const lab = (c: Vec2, a0: number, a1: number, r: number) => { const m = (a0 + a1) / 2; return v(c.x + r * Math.cos(m), c.y + r * Math.sin(m)); };
  const F = (p: Vec2, tf: typeof tfP) => applyTransform(p, tf, 1);
  return {
    incisions: [[tp, P, Q, tq]],
    pieces: [tri1, tri2],
    // Lecho: el paralelogramo P-tq-Q-tp se deforma hasta el que forman los dos colgajos ya transpuestos.
    skin: { from: [P, tq, Q, tp], to: [F(P, tfQ), F(tq, tfQ), F(Q, tfP), F(tp, tfP)] },
    arcs: [
      { pts: arcP, label: `${Math.round(deg(Math.abs(aP)))}°`, at: lab(P, 0, aP, rp * 1.75) },
      { pts: arcQ, label: `${Math.round(deg(Math.abs(aQw - Math.PI)))}°`, at: lab(Q, Math.PI, aQw, rq * 1.75) },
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
      instruction: `El eje es la cicatriz de ${L} mm (miembro central). Marca las puntas de los dos miembros laterales: iguales al eje, paralelos entre sí, en lados opuestos y a ${theta}° del eje, de modo que el trazo forme una Z.`,
      hint: `Desde cada extremo del eje traza un miembro de ${L} mm a ${theta}° del eje: uno hacia arriba y otro hacia abajo, paralelos (una Z). Quedan dos colgajos triangulares, A y B, entre el eje y cada miembro. Se levantan, se transponen (cada uno cambia de lado) y se suturan: la cicatriz central gira y se alarga en el sentido del eje original.`,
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
    return b; // figura de referencia: la rama del extremo P baja a la derecha y la del extremo Q sube a la izquierda
  },
  design: (m) => design(m),
  evaluate,
};
void scale;
