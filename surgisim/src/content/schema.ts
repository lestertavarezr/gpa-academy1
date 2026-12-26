import { z } from 'zod';

/**
 * Authoring format of a procedure. It contains the answers, so it must never be
 * sent to the browser as is: see `publish.ts`.
 */

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use kebab-case');
const text = z.string().trim().min(1);

export const gestureTypes = ['cut', 'clip', 'suture', 'retract', 'identify'] as const;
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
  /** Id of the 3D node the step acts on (see src/scene/registry.ts). */
  target: id.optional(),
  /** Only for `select_instrument`: what goes into the target port. */
  instrument: id.optional(),
  /** Guided-mode hint. On `info` steps it is the text to read, shown in every mode. */
  hint: text.optional(),
  decision: decision.optional(),
  critical: z.boolean().default(false),
  /** Shown when a critical step is failed and the case stops. */
  consequence: text.optional(),
  /** Neighbouring steps that share a group can be done in any order. Not for `info` or `decision`. */
  group: id.optional(),
  /** Flags granted when the step is completed, e.g. `cvs-confirmed`. */
  sets: z.array(id).default([]),
});

/** An action the user can attempt at any time that stops the case unless the flags are held. */
const hazard = z.strictObject({
  id,
  action: z.enum(gestureTypes),
  target: id,
  /** Empty means the action is never acceptable. */
  unless: z.array(id),
  consequence: text,
  rationale: text,
});

const phase = z.strictObject({
  id,
  title: text,
  objective: text,
  view: z.enum(['external', 'laparoscopic']),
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

/** True while the hazard would harm the patient. */
export function isArmed(h: { unless: string[] }, flags: ReadonlySet<string>): boolean {
  return h.unless.length === 0 || !h.unless.every((f) => flags.has(f));
}

export const procedureSchema = z
  .strictObject({
    id,
    title: text,
    specialty: text,
    /** Id of the 3D scene in src/scene/registry.ts. */
    scene: id,
    /** Tray contents. Include distractors: the whole list is public. */
    instruments: z.array(z.strictObject({ id, name: text })).default([]),
    scoring,
    phases: z.array(phase).min(1),
    hazards: z.array(hazard).default([]),
    /** Scene nodes offered although no step or hazard uses them, so the right one does not stand out. */
    decoys: z.array(id).default([]),
    references: z.array(text).min(1),
  })
  .superRefine((procedure, ctx) => {
    const fail = (message: string, path: (string | number)[]) => ctx.addIssue({ code: 'custom', message, path });
    const seen = new Set<string>();
    const unique = (value: string, path: (string | number)[]) => {
      if (seen.has(value)) fail(`duplicate id "${value}"`, path);
      seen.add(value);
    };
    const instruments = new Set(procedure.instruments.map((i) => i.id));
    const flags = new Set<string>();
    const actions = new Set<string>();

    procedure.phases.forEach((p, i) => {
      unique(p.id, ['phases', i, 'id']);
      if (!p.steps.some((s) => s.type === 'decision')) {
        fail('every phase needs a clinical decision', ['phases', i, 'steps']);
      }
      const groups = new Set<string>();
      let before = new Set(flags);
      p.steps.forEach((s, j) => {
        // Inside a group nothing can rely on what another member sets.
        const sameGroup = s.group !== undefined && s.group === p.steps[j - 1]?.group;
        if (!sameGroup) before = new Set(flags);
        const path = ['phases', i, 'steps', j];
        unique(s.id, [...path, 'id']);
        if ((s.type === 'decision') !== (s.decision !== undefined)) {
          fail('"decision" goes with type "decision" and only with it', path);
        }
        if ((s.type === 'select_instrument') !== (s.instrument !== undefined)) {
          fail('"instrument" goes with type "select_instrument" and only with it', path);
        }
        if (s.group && !sameGroup) {
          if (groups.has(s.group)) fail('steps of a group must be together', path);
          groups.add(s.group);
        }
        if (s.type === 'info' || s.type === 'decision') {
          if (s.group) fail('only gestures and instruments can be grouped', path);
        } else {
          // The engine ignores repeats, so the case could never go on.
          const action = [s.type, s.target, s.instrument].join(':');
          if (actions.has(action)) fail('an earlier step already does this', path);
          actions.add(action);
        }
        if (s.instrument && !instruments.has(s.instrument)) fail(`unknown instrument "${s.instrument}"`, path);
        if (s.type !== 'decision') {
          if (!s.hint) fail('this step type needs a hint', path);
          if (s.type !== 'info' && !s.target) fail('this step type needs a target', path);
          // Only a decision can be failed for good; other gestures are retried or are hazards.
          if (s.critical) fail('only decisions can be critical: use a hazard', path);
        }
        if (s.critical && !s.consequence) fail('a critical step needs a consequence', path);
        // Otherwise a wrong answer would move on without the flag and leave a trap ahead.
        if (s.type === 'decision' && s.sets.length > 0 && !s.critical) {
          fail('a decision that sets flags must be critical', path);
        }
        for (const h of procedure.hazards) {
          if (h.action === s.type && h.target === s.target && isArmed(h, before)) {
            fail(`step would trigger hazard "${h.id}": its flags are not set by earlier steps`, path);
          }
        }
        s.sets.forEach((f) => flags.add(f));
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
export type Gesture = (typeof gestureTypes)[number];
