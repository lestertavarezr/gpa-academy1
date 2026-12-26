import { describe, expect, it } from 'vitest';
import demo from '../fixtures/demo-procedure.json';
import { splitProcedure } from '../../src/content/publish';
import { catalogue } from '../../src/content/catalogue';
import { procedures } from '../../src/server/procedures';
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

describe('groups', () => {
  const base = (): ProcedureInput => {
    const p = copy();
    p.phases[0].steps.push(
      { id: 'clip-one', type: 'clip', target: 'cystic-artery-clip-1', hint: 'Pista', group: 'clips' },
      { id: 'clip-two', type: 'clip', target: 'cystic-artery-clip-2', hint: 'Pista', group: 'clips' },
    );
    return p;
  };

  it('accepts neighbours', () => expect(messages(base())).toEqual([]));

  it('rejects a split group and a repeated action', () => {
    const p = base();
    p.phases[0].steps.splice(3, 0, { id: 'between', type: 'info', hint: 'Texto' });
    expect(messages(p)).toContain('steps of a group must be together');
    const q = base();
    q.phases[0].steps[3].target = 'cystic-artery-clip-1';
    expect(messages(q)).toContain('an earlier step already does this');
  });

  it('rejects a member that needs a flag set inside its own group', () => {
    const p = base();
    p.phases[0].steps[2].sets = ['first-clip'];
    p.hazards!.push({ id: 'h', action: 'clip', target: 'cystic-artery-clip-2', unless: ['first-clip'], consequence: 'x', rationale: 'x' });
    expect(messages(p).join()).toContain('would trigger hazard "h"');
  });
});

describe('catalogue', () => {
  const items = catalogue.flatMap((g) => g.items);
  it('lists 21 different procedures', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(21);
    expect(new Set(items.map((i) => i.title)).size).toBe(21);
  });
  it('agrees with the content files', () => {
    for (const p of procedures().values()) {
      if (p.id !== 'practica-de-gestos') expect(items).toContainEqual({ id: p.id, title: p.title });
    }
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

  it('names only the scene nodes that are not used', () => {
    expect(definition.hidden).toContain('cystic-artery-line');
    expect(definition.hidden).not.toContain('main-bile-duct-line');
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

  it('reports a decoy that does not exist', () => {
    const p = procedureSchema.parse(demo);
    p.decoys = ['nope'];
    expect(checkTargets(p)).toHaveLength(1);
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
