import { z } from 'zod';

/**
 * Authoring format of a procedure. It contains the answers, so it must never be
 * sent to the browser as is: see `publish.ts`.
 */

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use kebab-case');
const text = z.string().trim().min(1);

export const gestureTypes = ['cut', 'clip', 'suture'] as const;
export const stepTypes = [...gestureTypes, 'select_instrument', 'decision', 'info'] as const;

const decision = z
  .strictObject({
    question: text,
    options: z.array(text).min(2).max(6),
    correct: z.number().int().nonnegative(),
    rationale: text,
  })
  .refine((d) => d.correct < d.options.length, { message: 'correct is out of range', path: ['correct'] });

const step = z.strictObject({
  id,
  type: z.enum(stepTypes),
  /** Id of the 3D node the step acts on. */
  target: id.optional(),
  hint: text.optional(),
  decision: decision.optional(),
  critical: z.boolean().default(false),
  /** Shown when a critical step is failed and the case stops. */
  consequence: text.optional(),
  /** Flags granted when the step is completed, e.g. `cvs-confirmed`. */
  sets: z.array(id).default([]),
});

/** An action the user can attempt at any time that stops the case unless the flags are held. */
const hazard = z.strictObject({
  id,
  action: z.enum(gestureTypes),
  target: id,
  unless: z.array(id).min(1),
  consequence: text,
  rationale: text,
});

const phase = z.strictObject({
  id,
  title: text,
  objective: text,
  commonErrors: z.array(text).min(1),
  steps: z.array(step).min(1),
});

const weight = z.number().min(0).max(100);

const scoring = z
  .strictObject({
    weights: z.strictObject({ precision: weight, order: weight, decisions: weight, time: weight }),
    passingScore: z.number().min(0).max(100),
    timeLimitSec: z.number().int().positive(),
  })
  .refine((s) => Object.values(s.weights).reduce((a, b) => a + b, 0) === 100, {
    message: 'weights must add up to 100',
    path: ['weights'],
  });

export const procedureSchema = z
  .strictObject({
    id,
    title: text,
    specialty: text,
    scoring,
    phases: z.array(phase).min(1),
    hazards: z.array(hazard).default([]),
    references: z.array(text).min(1),
  })
  .superRefine((procedure, ctx) => {
    const fail = (message: string, path: (string | number)[]) => ctx.addIssue({ code: 'custom', message, path });
    const seen = new Set<string>();
    const unique = (value: string, path: (string | number)[]) => {
      if (seen.has(value)) fail(`duplicate id "${value}"`, path);
      seen.add(value);
    };
    const flags = new Set<string>();

    procedure.phases.forEach((p, i) => {
      unique(p.id, ['phases', i, 'id']);
      if (!p.steps.some((s) => s.type === 'decision')) {
        fail('every phase needs a clinical decision', ['phases', i, 'steps']);
      }
      p.steps.forEach((s, j) => {
        const path = ['phases', i, 'steps', j];
        unique(s.id, [...path, 'id']);
        s.sets.forEach((f) => flags.add(f));
        if ((s.type === 'decision') !== (s.decision !== undefined)) {
          fail('"decision" goes with type "decision" and only with it', path);
        }
        if (s.type !== 'decision' && s.type !== 'info') {
          if (!s.target) fail('this step type needs a target', path);
          if (!s.hint) fail('this step type needs a hint for guided mode', path);
        }
        if (s.critical && !s.consequence) fail('a critical step needs a consequence', path);
      });
    });

    procedure.hazards.forEach((h, i) => {
      unique(h.id, ['hazards', i, 'id']);
      for (const f of h.unless) {
        if (!flags.has(f)) fail(`no step sets the flag "${f}"`, ['hazards', i, 'unless']);
      }
    });
  });

export type Procedure = z.infer<typeof procedureSchema>;
export type ProcedureInput = z.input<typeof procedureSchema>;
export type StepType = (typeof stepTypes)[number];
