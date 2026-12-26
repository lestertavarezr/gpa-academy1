import type { Procedure, StepType } from './schema';

/** What the browser is allowed to see. */
export interface PublicDefinition {
  id: string;
  title: string;
  specialty: string;
  timeLimitSec: number;
  phases: {
    id: string;
    title: string;
    objective: string;
    steps: { id: string; type: StepType; target?: string; decision?: { question: string; options: string[] } }[];
  }[];
  references: string[];
}

/** Server-only: everything that would give away how to pass. */
export interface AnswerKey {
  scoring: Procedure['scoring'];
  steps: Record<string, { hint?: string; correct?: number; rationale?: string; critical: boolean; consequence?: string; sets: string[] }>;
  commonErrors: Record<string, string[]>;
  hazards: Procedure['hazards'];
}

/**
 * Splits an authored procedure in two. Fields are copied one by one on purpose:
 * a field added to the schema stays private until someone publishes it here.
 */
export function splitProcedure(p: Procedure): { definition: PublicDefinition; answerKey: AnswerKey } {
  const definition: PublicDefinition = {
    id: p.id,
    title: p.title,
    specialty: p.specialty,
    timeLimitSec: p.scoring.timeLimitSec,
    phases: p.phases.map((phase) => ({
      id: phase.id,
      title: phase.title,
      objective: phase.objective,
      steps: phase.steps.map((s) => ({
        id: s.id,
        type: s.type,
        ...(s.target && { target: s.target }),
        ...(s.decision && { decision: { question: s.decision.question, options: s.decision.options } }),
      })),
    })),
    references: p.references,
  };

  const answerKey: AnswerKey = {
    scoring: p.scoring,
    steps: Object.fromEntries(
      p.phases.flatMap((phase) => phase.steps).map((s) => [
        s.id,
        {
          hint: s.hint,
          correct: s.decision?.correct,
          rationale: s.decision?.rationale,
          critical: s.critical,
          consequence: s.consequence,
          sets: s.sets,
        },
      ]),
    ),
    commonErrors: Object.fromEntries(p.phases.map((phase) => [phase.id, phase.commonErrors])),
    hazards: p.hazards,
  };

  return { definition, answerKey };
}
