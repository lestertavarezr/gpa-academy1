import type { Vec2 } from '../geometry/math';
import { rotate } from '../geometry/math';
import type { EvalResult } from '../common/types';

export type Transform =
  | { kind: 'rotate'; pivot: Vec2; angle: number }
  | { kind: 'translate'; vec: Vec2 };

/** Aplica una fracción k (0..1) de la transferencia rígida a un punto. */
export function applyTransform(p: Vec2, t: Transform, k = 1): Vec2 {
  return t.kind === 'rotate' ? rotate(p, t.angle * k, t.pivot) : { x: p.x + t.vec.x * k, y: p.y + t.vec.y * k };
}
export const applyToPoly = (poly: Vec2[], t: Transform, k = 1): Vec2[] => poly.map((p) => applyTransform(p, t, k));

export interface FlapPiece { id: string; label: string; poly: Vec2[]; transform: Transform }
export interface FlapDesign {
  /** Polilíneas de incisión (se recorren al "reproducir incisión"). */
  incisions: Vec2[][];
  pieces: FlapPiece[];
}

export interface FixedShape {
  id: string;
  kind: 'poly' | 'line' | 'point' | 'circle';
  pts: Vec2[];
  r?: number;
  label?: string;
  role: 'defect' | 'guide' | 'pivot';
}

export interface FlapParams { angle?: number }

export type IndicatorKind = 'giro' | 'avance' | 'desplazamiento';

export interface FlapCaseDef {
  id: string;
  title: string;
  /** Consigna: siempre visible. */
  instruction: string;
  /** Pista del paso activo (guiado, o ayuda en práctica). */
  hint: string;
  markLabels: string[];
  markCount: number;
  defect: Vec2[];
  fixed: FixedShape[];
  view: { cx: number; cy: number; half: number };
  paramChoices?: { angle?: number[] };
  indicator: IndicatorKind;
  /** Texto del cierre para la ayuda de pantalla. */
  closureHelp: string;
  /** Ejercicio de comparación con una figura guardada (no se deriva el trazado del colgajo a partir de sus reglas). */
  figureFit?: boolean;
}

export const FIGURE_FIT_NOTICE = 'Figura de referencia: el programa compara tus marcas con un dibujo guardado y traslada el bloque de forma rígida. No deriva el trazado real de este colgajo a partir de sus reglas de diseño; sirve para practicar la lectura del movimiento, no para aprender el diseño.';

export interface FlapModel {
  id: string;
  defaultParams: FlapParams;
  evaluationParams: FlapParams;
  caseDef(p: FlapParams): FlapCaseDef;
  referenceMarks(p: FlapParams, near?: Vec2[]): Vec2[];
  design(marks: Vec2[], p: FlapParams): FlapDesign | null;
  evaluate(marks: Vec2[], p: FlapParams): EvalResult;
}

export const SQ3 = Math.sqrt(3);
