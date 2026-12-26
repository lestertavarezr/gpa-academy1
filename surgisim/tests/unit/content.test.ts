import { describe, expect, it } from 'vitest';
import demo from '../fixtures/demo-procedure.json';
import { splitProcedure } from '../../src/content/publish';
import { checkTargets } from '../../src/scene/registry';
import { procedureSchema, type ProcedureInput } from '../../src/content/schema';

const copy = () => structuredClone(demo) as ProcedureInput;
const messages = (input: unknown) => procedureSchema.safeParse(input).error?.issues.map((i) => i.message) ?? [];

describe('procedureSchema', () => {
  it('accepts the demo procedure', () => {
    expect(messages(copy())).toEqual([]);
  });

  it('requires a decision in every phase', () => {
    const p = copy();
    p.phases[0].steps.shift();
    p.hazards = [];
    expect(messages(p)).toContain('every phase needs a clinical decision');
  });

  it('rejects an answer that points outside the options', () => {
    const p = copy();
    p.phases[0].steps[0].decision!.correct = 2;
    expect(messages(p)).toContain('correct is out of range');
  });

  it('rejects duplicate ids', () => {
    const p = copy();
    p.phases[0].steps[1].id = 'confirm-view';
    expect(messages(p)).toContain('duplicate id "confirm-view"');
  });

  it('rejects a hazard that nothing can disarm', () => {
    const p = copy();
    p.hazards![0].unless = ['never-set'];
    expect(messages(p)).toContain('no step sets the flag "never-set"');
  });

  it('rejects a step that walks into its own hazard', () => {
    const p = copy();
    p.phases[0].steps.reverse();
    expect(messages(p).join()).toContain('would trigger hazard "early-cut"');
  });

  it('rejects a skippable decision that sets flags', () => {
    const p = copy();
    p.phases[0].steps[0].critical = false;
    expect(messages(p)).toContain('a decision that sets flags must be critical');
  });

  it('requires weights to add up to 100', () => {
    const p = copy();
    p.scoring.weights.time = 20;
    expect(messages(p)).toContain('weights must add up to 100');
  });

  it('requires a consequence on critical steps', () => {
    const p = copy();
    delete p.phases[0].steps[0].consequence;
    expect(messages(p)).toContain('a critical step needs a consequence');
  });
});

describe('splitProcedure', () => {
  const { definition, answerKey } = splitProcedure(procedureSchema.parse(demo));

  it('keeps answers, hints and hazards out of the public definition', () => {
    const published = JSON.stringify(definition);
    // Order and targets count as answers too.
    const secrets = ['secreta', 'correct', 'hazards', 'view-confirmed', 'Consecuencia', 'Error frecuente', 'steps', 'cystic-duct-line'];
    for (const secret of secrets) {
      expect(published).not.toContain(secret);
    }
  });

  it('keeps them in the answer key', () => {
    expect(answerKey.hazards).toHaveLength(2);
    expect(procedureSchema.parse(answerKey)).toEqual(answerKey);
  });
});

describe('checkTargets', () => {
  it('accepts the demo', () => {
    expect(checkTargets(procedureSchema.parse(demo))).toEqual([]);
  });

  it('reports nodes that are missing or in the other view', () => {
    const p = procedureSchema.parse(demo);
    p.phases[0].steps[1].target = 'nope';
    p.hazards[0].target = 'umbilical-line';
    expect(checkTargets(p)).toHaveLength(2);
    p.phases[0].steps[1] = { ...p.phases[0].steps[1], type: 'suture', target: 'umbilical-line' };
    expect(checkTargets(p)[0]).toMatch(/not in the laparoscopic view/);
  });
});
