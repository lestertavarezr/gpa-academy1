import type { Control } from '@gpa/shared';

export interface ProcedureCard {
  id: string; module: 'colgajos' | 'suturas'; name: string; kind: string; specialty: string; region: string;
  difficulty: 'básica' | 'intermedia' | 'avanzada'; interactive: boolean;
  /** Estado de revisión por experto. Pendiente hasta que el Dr. Lester lo apruebe en el catálogo. */
  revisionExperto: string;
  summary: string; catalogNote?: string;
}
export interface ProcedureDetail extends ProcedureCard { description: string; steps: string[]; notes: string[]; references: string[] }

export interface AttemptDto {
  id: string; procedureId: string; mode: 'guiado' | 'practica' | 'evaluacion'; status: 'en-curso' | 'completado';
  startedAt: string; completedAt: string | null; durationSeconds: number | null; score: number | null; accuracy: number | null; closure: number | null;
  stepsCompleted: number | null; stepsTotal: number | null; errorCount: number | null; sequenceViolations: number | null; helpUsed: number | null;
  isExample: boolean; areasToImprove: string[]; feedback: string[]; checks: Control[];
}

export interface Analytics {
  minutes: number; attempts: number; avgScore: number | null; bestScore: number | null; totalErrors: number; sequenceViolations: number; helpUsed: number;
  areasToImprove: { area: string; count: number }[];
  byMode: Record<string, { attempts: number; avgScore: number | null }>;
  byModule: Record<string, { attempts: number; avgScore: number | null }>;
  series: { at: string; score: number; procedureId: string; mode: string }[];
  exampleAttempts: number; includesExample: boolean;
}

export const MODE_NAME: Record<string, string> = { guiado: 'Guiado', practica: 'Práctica', evaluacion: 'Evaluación' };
export const MODULE_NAME: Record<string, string> = { colgajos: 'Colgajos', suturas: 'Suturas' };
