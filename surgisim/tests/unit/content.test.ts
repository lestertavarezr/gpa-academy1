import { describe, expect, it } from 'vitest';
import demo from '../fixtures/demo-procedure.json';
import { splitProcedure } from '../../src/content/publish';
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
    for (const secret of ['secreta', 'correct', 'rationale', 'hazards', 'view-confirmed', 'Consecuencia', 'Error frecuente']) {
      expect(published).not.toContain(secret);
    }
  });

  it('keeps them in the answer key', () => {
    expect(answerKey.steps['confirm-view']).toMatchObject({ correct: 1, critical: true });
    expect(answerKey.hazards).toHaveLength(1);
  });
});
