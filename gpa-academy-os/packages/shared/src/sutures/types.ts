import type { Vec2 } from '../geometry/math';
import type { Mode } from '../common/types';

export type KnotKind = 'square' | 'surgeon' | 'aberdeen';
export interface KnotTurn { kind: 'simple' | 'doble' | 'bucle'; dir: 1 | -1 }

/** Una pasada de aguja: entrada y salida en el plano y valores del modelo (ángulo y profundidad). */
export interface SPass { entry: Vec2; exit: Vec2; angle: number; depth: number }

export interface SutureSubmission {
  passes: SPass[];
  /** Índices de pasadas tras las cuales se pasó por el bucle (continua bloqueante, Kessler). */
  loops: number[];
  /** Acercamiento de los bordes en mm (distancia que se cierra de la separación inicial); null si no se registró. */
  approach: number | null;
  knot: KnotTurn[];
  params?: { knot?: KnotKind };
}

export interface PassSpec {
  /** Posición de la entrada a lo largo de la herida (mm). */
  x: number;
  /** Desplazamiento a lo largo de la herida entre entrada y salida (mm). */
  dx: number;
  /** Lado de la entrada: +1 o −1. */
  dir: 1 | -1;
  /** Verdadero si la pasada cruza la herida. */
  cross: boolean;
  /** Distancia al borde en la entrada y en la salida (mm). */
  dEntry: number;
  dExit: number;
  depth: number;
  angle: number;
  /** Tras esta pasada hay que pasar por el bucle. */
  loop: boolean;
}

export interface SutureSpec {
  id: string;
  layout: 'line' | 'circle';
  passes: PassSpec[];
  knot: KnotKind;
  /** Si el nudo puede elegirse entre cuadrado y cirujano (solo la técnica "nudo"). */
  knotChoice?: boolean;
  /** Si la técnica pide registrar el acercamiento de los bordes. */
  approach: boolean;
  /** Número de cruces entre segmentos de pasada que exige la figura (ocho, Bunnell). */
  crossings?: number;
  circle?: { radius: number; step: number; arc: number };
  /** Tejido que se dibuja bajo la figura; por omisión, piel. */
  tissue?: 'piel' | 'tendon';
  instruction: string;
  hint: string;
}

export interface SutureCaseDef {
  id: string;
  title: string;
  instruction: string;
  hint: string;
  layout: 'line' | 'circle';
  passCount: number;
  loopCount: number;
  knot: KnotKind;
  knotChoices?: KnotKind[];
  approach: boolean;
  tissue: 'piel' | 'tendon';
  /** Mitad de la longitud dibujada de la herida y separación inicial entre bordes. */
  wound: { half: number; gap: number };
  reference: SutureSubmission;
  view: { cx: number; cy: number; half: number };
  steps: { id: string; label: string }[];
}

export type { Mode };
