import { hiddenNodes } from '../scene/registry';
import type { Procedure } from './schema';

/**
 * What the browser gets up front. Steps are left out: their order and targets
 * are part of the exam, so the server reveals them one at a time (engine/view.ts).
 */
export interface PublicDefinition {
  id: string;
  title: string;
  specialty: string;
  scene: string;
  timeLimitSec: number;
  instruments: { id: string; name: string }[];
  phases: { id: string; title: string; objective: string; view: Procedure['phases'][number]['view'] }[];
  references: string[];
  /** Scene nodes this procedure does not offer. */
  hidden: string[];
}

/**
 * Splits an authored procedure for storage: `definition` is public and
 * `answerKey` (the whole document) is server-only. Public fields are copied one
 * by one, so a field added to the schema stays private until published here.
 */
export function splitProcedure(p: Procedure): { definition: PublicDefinition; answerKey: Procedure } {
  return {
    definition: {
      id: p.id,
      title: p.title,
      specialty: p.specialty,
      scene: p.scene,
      timeLimitSec: p.scoring.timeLimitSec,
      instruments: p.instruments.map(({ id, name }) => ({ id, name })),
      phases: p.phases.map(({ id, title, objective, view }) => ({ id, title, objective, view })),
      references: p.references,
      hidden: hiddenNodes(p),
    },
    answerKey: p,
  };
}
