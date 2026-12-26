import type { Procedure } from '../src/content/schema';
import type { Action } from '../src/engine/engine';

/** The perfect run, derived from the content. */
export const solve = (p: Procedure): Action[] =>
  p.phases
    .flatMap((phase) => phase.steps)
    .map((s): Action => {
      switch (s.type) {
        case 'info':
          return { type: 'acknowledge', stepId: s.id };
        case 'decision':
          return { type: 'decide', stepId: s.id, option: s.decision!.correct };
        case 'select_instrument':
          return { type: s.type, target: s.target!, instrument: s.instrument! };
        default:
          return { type: s.type, target: s.target!, precision: 0.9 };
      }
    });
