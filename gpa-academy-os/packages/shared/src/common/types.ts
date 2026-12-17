import type { Vec2 } from '../geometry/math';

export type Mode = 'guiado' | 'practica' | 'evaluacion';
export const MODES: Mode[] = ['guiado', 'practica', 'evaluacion'];
export const MODE_LABEL: Record<Mode, string> = { guiado: 'Guiado', practica: 'Práctica', evaluacion: 'Evaluación' };
export const MODE_HELP: Record<Mode, string> = {
  guiado: 'Muestra la pista del paso activo y la referencia visible.',
  practica: 'Muestra las medidas. La pista y la referencia aparecen solo si pides ayuda contextual; la ayuda queda registrada y no cambia el puntaje.',
  evaluacion: 'Muestra solo la consigna. Sin pistas ni referencia hasta después de guardar.',
};

export type ReviewStatus = 'pendiente' | 'en-revision' | 'validado';
export type ModuleId = 'colgajos' | 'suturas';

/** Una medición de diseño frente a su objetivo, con banda de crédito completo y cero. */
export interface Control {
  id: string;
  label: string;
  unit: string;
  measured: number | null;
  target: number;
  error: number;
  /** Error hasta el cual el crédito es completo. */
  full: number;
  /** Error a partir del cual el crédito es cero. */
  zero: number;
  /** 0..1 */
  score: number;
  achieved: boolean;
  /** Frase de retroalimentación cuando no se logra. */
  advice: string;
  /** Área a reforzar a la que contribuye. */
  area: string;
}

export interface EvalResult {
  controls: Control[];
  /** 0..1: fracción cubierta, aproximación o equivalente (ver closureLabel). */
  closure: number;
  closureLabel: string;
  /** Texto con el cálculo del cierre, para la pantalla de resultados. */
  closureDetail: string;
}

/** Acciones que el cliente registra y el servidor vuelve a jugar. */
export type SessionAction =
  | { t: 'revisar' }
  | { t: 'marcar' }
  | { t: 'confirmar' }
  | { t: 'mover' }
  | { t: 'ayuda' };

export const ACTION_TYPES = ['revisar', 'marcar', 'confirmar', 'mover', 'ayuda'] as const;

export interface StepStatus { id: string; label: string; done: boolean }

export interface ScoreBreakdown {
  score: number;
  accuracy: number;
  closure: number;
  stepCompletion: number;
  sequence: number;
  stepsCompleted: number;
  stepsTotal: number;
  errorCount: number;
  sequenceViolations: number;
  helpUsed: number;
}

export interface AttemptEvaluation extends ScoreBreakdown {
  checks: Control[];
  steps: StepStatus[];
  areasToImprove: string[];
  feedback: string[];
  closureLabel: string;
  closureDetail: string;
  empty: boolean;
}

export type { Vec2 };
