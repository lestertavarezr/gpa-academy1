import { bandScoreSafe } from './util';
import { bbox, circlePoly, coverage, dist, fromAngle, rad, rotate, sub, v, type Vec2 } from '../geometry/math';
import { makeControl } from '../common/score';
import type { EvalResult } from '../common/types';
import { applyToPoly, applyTransform, type FlapCaseDef, type FlapDesign, type FlapModel, type FlapParams, type IndicatorKind, type Transform } from './types';
import { zplastyModel, zFactor } from './zplasty';

/**
 * Colgajos añadidos: motor de ajuste a una figura dibujada. La persona marca vértices del
 * colgajo; el programa compara cada marca con la figura y traslada el bloque de forma rígida.
 * No describe perfusión, grosor ni tejido.
 */
interface PieceDef {
  id: string; label: string;
  /** Polígono en su posición final (cubre el defecto). */
  final: Vec2[];
  tf: Transform;
  /** Índices de vértices (de la pieza inicial) que son marcas. */
  marks: number[];
}
interface AddedDef {
  id: string; title: string; defect: Vec2[]; pieces: PieceDef[];
  markLabels: string[]; indicator: IndicatorKind; pivot?: Vec2; note: string; summary: string;
}

const inverse = (t: Transform): Transform => (t.kind === 'rotate' ? { kind: 'rotate', pivot: t.pivot, angle: -t.angle } : { kind: 'translate', vec: v(-t.vec.x, -t.vec.y) });
const initialOf = (p: PieceDef): Vec2[] => applyToPoly(p.final, inverse(p.tf));

const D6 = circlePoly(v(0, 0), 6, 32);
const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)];
const ell = (a: number, b: number, n = 12): Vec2[] => Array.from({ length: n }, (_, i) => v(a * Math.cos((2 * Math.PI * i) / n), b * Math.sin((2 * Math.PI * i) / n)));
const HEX: Vec2[] = [v(-9, 0), v(-3, -8), v(5, -8), v(10, 0), v(5, 8), v(-3, 8)];
const RHOMB: Vec2[] = [v(-11, 0), v(0, -8.5), v(11, 0), v(0, 8.5)];
const half = (lower: boolean): Vec2[] => Array.from({ length: 9 }, (_, i) => { const a = rad(180 - 22.5 * i) * (lower ? -1 : 1); return v(9 * Math.cos(a), 9 * Math.sin(a)); });
const rotAbout = (pivot: Vec2, deg: number): Transform => ({ kind: 'rotate', pivot, angle: rad(deg) });
const tr = (x: number, y: number): Transform => ({ kind: 'translate', vec: v(x, y) });
const piece = (id: string, label: string, final: Vec2[], tf: Transform, marks: number[]): PieceDef => ({ id, label, final, tf, marks });

const DEFS: AddedDef[] = [
  { id: 'dufourmentel', title: 'Colgajo de Dufourmentel', defect: D6, indicator: 'giro', pieces: [piece('colgajo', 'Colgajo romboidal', RHOMB, rotAbout(RHOMB[0], -90), [1, 2])], markLabels: ['Vértice lateral del colgajo', 'Vértice distal del colgajo'], note: 'Rombo de la figura girado 90° sobre su vértice.', summary: 'Colgajo romboidal de rotación con ángulos abiertos.' },
  { id: 'webster-30', title: 'Colgajo de Webster 30°', defect: D6, indicator: 'giro', pieces: [piece('colgajo', 'Colgajo', HEX, rotAbout(HEX[0], -90), [2, 3])], markLabels: ['Vértice lateral del colgajo', 'Vértice distal del colgajo'], note: 'Hexágono de la figura girado 90°; el nombre del colgajo no implica un ángulo medido aquí.', summary: 'Variante de colgajo de transposición.' },
  { id: 'a-t', title: 'Plastia A-T', defect: rect(-6, -4, 6, 4), indicator: 'avance', pieces: [piece('superior', 'Colgajo superior', rect(-7, -0.3, 7, 4.3), tr(0, -5), [2, 3]), piece('inferior', 'Colgajo inferior', rect(-7, -4.3, 7, 0.3), tr(0, 5), [0, 1])], markLabels: ['Esquina distal del colgajo superior', 'Esquina distal del colgajo inferior'], note: 'Dos rectángulos avanzan uno hacia el otro.', summary: 'Dos colgajos de avance opuestos.' },
  { id: 'h-plastia', title: 'H-plastia', defect: rect(-4, -6, 4, 6), indicator: 'avance', pieces: [piece('izquierdo', 'Colgajo izquierdo', rect(-4.3, -6.5, 0.3, 6.5), tr(5, 0), [0, 3]), piece('derecho', 'Colgajo derecho', rect(-0.3, -6.5, 4.3, 6.5), tr(-5, 0), [1, 2])], markLabels: ['Esquina distal del colgajo izquierdo', 'Esquina distal del colgajo derecho'], note: 'Dos rectángulos avanzan horizontalmente.', summary: 'Dos colgajos de avance enfrentados formando una H.' },
  { id: 'w-plastia', title: 'W-plastia', defect: rect(-7, -3, 7, 3), indicator: 'avance', pieces: [piece('zigzag', 'Banda en W', [v(-8, -4), v(8, -4), v(8, 3.2), v(4, 5), v(0, 3.2), v(-4, 5), v(-8, 3.2)], tr(0, -8), [3, 5])], markLabels: ['Pico derecho del W', 'Pico izquierdo del W'], note: 'Banda con borde en zigzag que se desplaza en bloque.', summary: 'Borde en zigzag de la figura; no hay cálculo de cicatriz.' },
  { id: 'y-v', title: 'Plastia Y-V', defect: D6, indicator: 'avance', pieces: [piece('isla', 'Isla', HEX, tr(0, -16), [2, 4])], markLabels: ['Vértice distal derecho', 'Vértice distal izquierdo'], note: 'Isla de la figura desplazada 16 mm.', summary: 'Avance en isla; sin perfusión.' },
  { id: 'abbe', title: 'Colgajo de Abbe', defect: rect(-5, 2, 5, 8), indicator: 'giro', pieces: [piece('colgajo', 'Colgajo de labio', rect(-5, 2, 5, 8), rotAbout(v(0, 0), 180), [0, 1])], markLabels: ['Esquina inferior izquierda del colgajo', 'Esquina inferior derecha del colgajo'], note: 'Giro de 180° sobre el pivote de la figura; sin pedículo vascular.', summary: 'Colgajo de transferencia con giro de 180° (Abbe, 1898).' },
  { id: 'rieger', title: 'Colgajo de Rieger', defect: D6, indicator: 'giro', pieces: [piece('colgajo', 'Colgajo de rotación', ell(10, 6.5), rotAbout(v(-10, 0), -90), [3, 4])], markLabels: ['Punto lateral del colgajo', 'Punto distal del colgajo'], note: 'Elipse de la figura girada 90°.', summary: 'Colgajo de rotación (Rieger, 1967).' },
  { id: 'keystone', title: 'Colgajo en clave (keystone)', defect: rect(-8, -4, 8, 4), indicator: 'avance', pieces: [piece('isla', 'Isla trapezoidal', [v(-9.5, -6), v(9.5, -6), v(9, 6), v(-9, 6)], tr(0, -10.2), [2, 3])], markLabels: ['Esquina distal derecha de la isla', 'Esquina distal izquierda de la isla'], note: 'Trapecio de la figura desplazado 10,2 mm; sin perforante.', summary: 'Isla trapezoidal de avance (Behan, 2003).' },
  { id: 'helice', title: 'Colgajo en hélice', defect: D6, indicator: 'giro', pieces: [piece('colgajo', 'Colgajo en hélice', ell(9, 6.5), rotAbout(v(-9, 0), -120), [2, 3])], markLabels: ['Punto lateral del colgajo', 'Punto distal del colgajo'], note: 'Elipse de la figura girada 120°; sin perforante.', summary: 'Colgajo con giro amplio.' },
  { id: 'moberg', title: 'Colgajo de Moberg', defect: rect(0, -5, 10, 5), indicator: 'avance', pieces: [piece('colgajo', 'Colgajo volar', rect(-0.2, -5.2, 10.2, 5.2), tr(10.5, 0), [0, 3])], markLabels: ['Esquina distal inferior', 'Esquina distal superior'], note: 'Rectángulo de la figura avanzado 10,5 mm.', summary: 'Avance rectangular (Moberg, 1964).' },
  { id: 'karapandzic', title: 'Colgajo de Karapandzic', defect: D6, indicator: 'giro', pieces: [piece('superior', 'Colgajo superior', half(false), rotAbout(v(-9, 0), -90), [4]), piece('inferior', 'Colgajo inferior', half(true), rotAbout(v(9, 0), 90), [4])], markLabels: ['Punto distal del colgajo superior', 'Punto distal del colgajo inferior'], note: 'Dos semicírculos que giran 90°; sin arteria.', summary: 'Avance-rotación circunferencial (Karapandzic, 1974).' },
  { id: 'bipediculado', title: 'Colgajo bipediculado', defect: D6, indicator: 'avance', pieces: [piece('banda', 'Banda bipediculada', rect(-8, -7, 8, 7), tr(0, -14.2), [2, 3])], markLabels: ['Esquina distal derecha de la banda', 'Esquina distal izquierda de la banda'], note: 'Banda de la figura desplazada 14,2 mm; no modela los dos pedículos.', summary: 'Avance de una banda de piel.' },
  { id: 'burow', title: 'Avance con triángulo de Burow', defect: D6, indicator: 'avance', pieces: [piece('colgajo', 'Colgajo', [v(-9, -7), v(9, -7), v(9, 7), v(-2, 7), v(-9, 2)], tr(15.2, 0), [0, 4])], markLabels: ['Vértice distal inferior', 'Vértice distal superior'], note: 'Pentágono de la figura desplazado 15,2 mm.', summary: 'Avance con escisión de un triángulo.' },
  { id: 'nasolabial', title: 'Colgajo nasolabial', defect: D6, indicator: 'giro', pieces: [piece('colgajo', 'Colgajo nasolabial', ell(10, 6.5), rotAbout(v(-10, 0), -90), [2, 3])], markLabels: ['Punto lateral del colgajo', 'Punto distal del colgajo'], note: 'Elipse de la figura girada 90°.', summary: 'Colgajo de transposición alargado.' },
  { id: 'banner', title: 'Colgajo en pendón (banner)', defect: rect(-8, -2.5, 8, 2.5), indicator: 'giro', pieces: [piece('colgajo', 'Colgajo en pendón', rect(-10, -3.5, 10, 3.5), rotAbout(v(-10, -3.5), -90), [1, 2])], markLabels: ['Esquina distal inferior', 'Esquina distal superior'], note: 'Banda estrecha de la figura girada 90°.', summary: 'Transposición de una banda estrecha.' },
  { id: 'este-oeste', title: 'Colgajo este-oeste', defect: D6, indicator: 'avance', pieces: [piece('este', 'Colgajo este', [v(-0.3, -7), v(8, -5), v(8, 5), v(-0.3, 7)], tr(-7, 0), [2, 1]), piece('oeste', 'Colgajo oeste', [v(-8, -5), v(0.3, -7), v(0.3, 7), v(-8, 5)], tr(7, 0), [3, 0])], markLabels: ['Esquina distal superior del colgajo este', 'Esquina distal superior del colgajo oeste'], note: 'Dos trapecios avanzan 7 mm hacia el centro.', summary: 'Dos avances opuestos, horizontal.' },
  { id: 'dedo-cruzado', title: 'Colgajo de dedo cruzado', defect: rect(-5, -4, 5, 4), indicator: 'giro', pieces: [piece('colgajo', 'Colgajo del dedo vecino', rect(-5, -4, 5, 4), rotAbout(v(0, 5), 180), [2, 3])], markLabels: ['Esquina distal derecha', 'Esquina distal izquierda'], note: 'Rectángulo de la figura girado 180°; sin falange.', summary: 'Colgajo cruzado con giro de 180° sobre una bisagra.' },
];

const total = (d: AddedDef) => d.pieces.reduce((s, p) => s + p.marks.length, 0);

function buildPieces(def: AddedDef, marks: Vec2[]) {
  let k = 0;
  return def.pieces.map((p) => {
    const poly = initialOf(p).map((q) => ({ ...q }));
    p.marks.forEach((vi) => { const m = marks[k++]; if (m) poly[vi] = m; });
    return { id: p.id, label: p.label, poly, transform: p.tf };
  });
}
function refMarks(def: AddedDef): Vec2[] {
  const out: Vec2[] = [];
  for (const p of def.pieces) { const ini = initialOf(p); p.marks.forEach((i) => out.push(ini[i])); }
  return out;
}

function makeAdded(def: AddedDef): FlapModel {
  const n = total(def);
  const ref = refMarks(def);
  const all = def.pieces.flatMap((p) => initialOf(p));
  const bb = bbox([...def.defect, ...all]);
  const view = { cx: (bb.minX + bb.maxX) / 2, cy: (bb.minY + bb.maxY) / 2, half: Math.max(24, Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) / 2 + 4) };
  const design = (marks: Vec2[]): FlapDesign | null => {
    if (marks.length < n) return null;
    const pieces = buildPieces(def, marks);
    return { incisions: pieces.map((p) => [...p.poly, p.poly[0]]), pieces };
  };
  return {
    id: def.id, defaultParams: {}, evaluationParams: {},
    caseDef(): FlapCaseDef {
      return {
        id: def.id, title: def.title,
        instruction: `Defecto dibujado. Marca ${n === 1 ? 'el vértice indicado' : `los ${n} vértices indicados`} del colgajo: se compara cada marca con la figura y el bloque se traslada de forma rígida.`,
        hint: `${def.note} Cada marca se evalúa por su distancia al vértice de la figura (crédito completo hasta 2 mm).`,
        markLabels: def.markLabels, markCount: n,
        defect: def.defect,
        fixed: [{ id: 'defecto', kind: 'poly', pts: def.defect, role: 'defect', label: 'Defecto' }],
        view, indicator: def.indicator,
        closureHelp: 'Fracción del defecto cubierta por el bloque trasladado.',
      };
    },
    referenceMarks: () => ref,
    design: (m) => design(m),
    evaluate(marks): EvalResult {
      const controls = ref.map((r, i) => makeControl({ id: `marca-${i + 1}`, label: `Marca ${i + 1}: ${def.markLabels[i] ?? 'vértice'}`, unit: 'mm', measured: marks[i] ? dist(marks[i], r) : null, target: 0, full: 2, zero: 8, area: 'Ajuste a la figura', advice: `La marca ${i + 1} (${def.markLabels[i] ?? 'vértice'}) se aleja de la figura dibujada.` }));
      let closure = 0, detail = 'Sin diseño completo.';
      const d = design(marks);
      if (d) {
        closure = coverage(def.defect, d.pieces.map((p) => applyToPoly(p.poly, p.transform)));
        detail = `El bloque trasladado cubre ${Math.round(closure * 100)} % del defecto (por muestreo). Compara con una figura dibujada; no describe perfusión.`;
      }
      return { controls, closure, closureLabel: 'Defecto cubierto', closureDetail: detail };
    },
  };
}

// ---- Variantes de Z: Z oblicua y Z de cuatro colgajos ----
function zVariant(opts: { id: string; title: string; axisDeg: number; theta: number; four: boolean }): FlapModel {
  const O = v(0, 0);
  const toLocal = (m: Vec2[]) => m.map((p) => rotate(p, rad(-opts.axisDeg), O));
  const toWorld = (m: Vec2[]) => m.map((p) => rotate(p, rad(opts.axisDeg), O));
  const params: FlapParams = { angle: opts.theta };
  const P = v(-10, 0), Q = v(10, 0);
  const world = (p: Vec2) => rotate(p, rad(opts.axisDeg), O);
  const lengthThreshold = 1.4;
  const model: FlapModel = {
    id: opts.id, defaultParams: params, evaluationParams: params,
    caseDef(): FlapCaseDef {
      const base = zplastyModel.caseDef(params);
      return {
        ...base, id: opts.id, title: opts.title,
        instruction: opts.four
          ? 'Marca las puntas de las dos ramas perpendiculares al eje (90°). La figura se divide en cuatro triángulos de 45° que se trasladan en bloque.'
          : `Marca las puntas de las dos ramas de una Z con el eje oblicuo (${opts.axisDeg}° respecto de la horizontal): iguales al eje y a ${opts.theta}°.`,
        hint: opts.four
          ? 'Cada rama mide lo mismo que el eje, perpendicular a él y en lados opuestos. No se usa el factor de Furnas y Fischer (1971).'
          : `Igual que la Z, con el eje inclinado. El umbral de ${lengthThreshold} para el cociente entre puntas y eje es de la figura; no tiene un cociente citado.`,
        fixed: [{ id: 'eje', kind: 'line', pts: [world(P), world(Q)], role: 'guide', label: 'Eje oblicuo' }, { id: 'centro', kind: 'point', pts: [O], role: 'pivot', label: 'Centro del eje' }],
        paramChoices: undefined,
        closureHelp: opts.four ? 'Fracción de la figura de referencia cubierta por los cuatro triángulos trasladados.' : `Cociente entre puntas y eje frente al umbral ${lengthThreshold} de la figura.`,
      };
    },
    referenceMarks: (p, near) => toWorld(zplastyModel.referenceMarks(params, near ? toLocal(near) : undefined)),
    design(marks) {
      if (marks.length < 2) return null;
      const local = toLocal(marks);
      const d = zplastyModel.design(local, params)!;
      const pieces = d.pieces.map((p) => ({ ...p, poly: toWorld(p.poly), transform: { kind: 'rotate' as const, pivot: O, angle: Math.PI } }));
      let out = pieces;
      if (opts.four) {
        // cada triángulo de 90° se divide por la bisectriz en dos de 45°
        out = pieces.flatMap((p) => {
          const [a, b, c] = p.poly; // a = extremo del eje, b = otro extremo, c = punta
          const m = v((b.x + c.x) / 2, (b.y + c.y) / 2);
          return [
            { ...p, id: `${p.id}-a`, label: `${p.label} (45° a)`, poly: [a, b, m] },
            { ...p, id: `${p.id}-b`, label: `${p.label} (45° b)`, poly: [a, m, c] },
          ];
        });
      }
      return { incisions: d.incisions.map((l) => toWorld(l)), pieces: out };
    },
    evaluate(marks): EvalResult {
      const base = zplastyModel.evaluate(toLocal(marks), params);
      if (marks.length < 2) return base;
      if (opts.four) {
        const refD = model.design(model.referenceMarks(params, marks), params)!;
        const mine = model.design(marks, params)!;
        const mineUnion = mine.pieces.map((p) => applyToPoly(p.poly, p.transform));
        const refPolys = refD.pieces.map((p) => applyToPoly(p.poly, p.transform));
        const closureAll = refPolys.reduce((sum, poly) => sum + coverage(poly, mineUnion), 0) / refPolys.length;
        return { ...base, closure: closureAll, closureLabel: 'Figura de referencia cubierta', closureDetail: `Los cuatro triángulos del diseño cubren ${Math.round(closureAll * 100)} % de la figura de referencia trasladada. No se usa el factor de Furnas y Fischer (1971).` };
      }
      const [a, b] = marks;
      const factor = dist(a, b) / 20;
      const closure = bandScoreSafe(factor, lengthThreshold);
      return { ...base, closure, closureLabel: 'Cociente puntas / eje', closureDetail: `Distancia entre puntas / eje = ${factor.toFixed(2)}; el umbral ${lengthThreshold} es de la figura (sin cociente citado). A ${opts.theta}° el factor derivado sería ${zFactor(opts.theta).toFixed(2)}.` };
    },
  };
  return model;
}

export const ADDED_FLAP_IDS = [...DEFS.map((d) => d.id), 'z-oblicua', 'z-cuatro'] as const;

export const addedModels: FlapModel[] = [
  ...DEFS.map(makeAdded),
  zVariant({ id: 'z-oblicua', title: 'Z-plastia oblicua', axisDeg: 30, theta: 60, four: false }),
  zVariant({ id: 'z-cuatro', title: 'Z de cuatro colgajos', axisDeg: 0, theta: 90, four: true }),
];
export const ADDED_SUMMARIES: Record<string, string> = Object.fromEntries([...DEFS.map((d) => [d.id, d.summary]), ['z-oblicua', 'Z con eje oblicuo.'], ['z-cuatro', 'Z con ramas a 90° divididas en cuatro triángulos.']]);
void fromAngle; void sub; void applyTransform;
