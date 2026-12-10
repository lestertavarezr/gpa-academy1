import { describe, expect, it } from 'vitest';
import { FLAP_CATALOG, FLAP_MODELS, evaluateFlapAttempt, zFactor, getFlapModel, effectiveParams, applyToPoly } from '../index';
import { coverage, dist, rad, rotate, v, polygonArea } from '../geometry/math';
import { computeScore } from '../common/score';
import { replay } from '../common/session';

const FULL = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }] as const;
const act = () => FULL.map((a) => ({ ...a })) as never;

describe('catálogo de colgajos', () => {
  it('tiene 28 interactivos y 11 de catálogo, todos con modelo si son interactivos', () => {
    expect(FLAP_CATALOG.filter((f) => f.interactive)).toHaveLength(28);
    expect(FLAP_CATALOG.filter((f) => !f.interactive)).toHaveLength(11);
    for (const f of FLAP_CATALOG) expect(Boolean(FLAP_MODELS[f.id])).toBe(f.interactive);
    expect(new Set(FLAP_CATALOG.map((f) => f.id)).size).toBe(39);
  });
});

describe('diseños de referencia de colgajos', () => {
  for (const f of FLAP_CATALOG.filter((x) => x.interactive)) {
    it(`${f.id}: la referencia puntúa alto en los tres modos`, () => {
      const m = FLAP_MODELS[f.id];
      for (const mode of ['guiado', 'practica', 'evaluacion'] as const) {
        const p = effectiveParams(f.id, mode);
        const marks = m.referenceMarks(p);
        const r = evaluateFlapAttempt(f.id, mode, { marks, params: p }, act());
        expect(r.score, `${f.id} ${mode} score`).toBeGreaterThanOrEqual(96);
        expect(r.errorCount, `${f.id} ${mode} controles`).toBe(0);
        expect(r.sequenceViolations).toBe(0);
      }
    });
    it(`${f.id}: el mismo diseño puntúa igual en cualquier modo`, () => {
      const m = FLAP_MODELS[f.id];
      const p = effectiveParams(f.id, 'evaluacion');
      const marks = m.referenceMarks(p).map((q) => ({ x: q.x + 0.7, y: q.y - 0.4 }));
      const a = evaluateFlapAttempt(f.id, 'guiado', { marks, params: p }, act()).score;
      const b = evaluateFlapAttempt(f.id, 'evaluacion', { marks, params: p }, act()).score;
      expect(a).toBe(b);
    });
  }
});

describe('Limberg', () => {
  it('construye el rombo de 60°/120° y acepta las cuatro orientaciones', () => {
    const m = FLAP_MODELS['limberg'];
    const def = m.caseDef({});
    expect(def.defect).toHaveLength(4);
    const side = (i: number) => dist(def.defect[i], def.defect[(i + 1) % 4]);
    expect([side(0), side(1), side(2), side(3)].every((s) => Math.abs(s - 20) < 1e-9)).toBe(true);
    expect(Math.abs(polygonArea(def.defect))).toBeCloseTo(400 * Math.sin(rad(60)), 6);
    const seen = new Set<string>();
    for (const near of [[v(0, -30), v(-17.3, -40)], [v(0, -30), v(17.3, -40)], [v(0, 30), v(17.3, 40)], [v(0, 30), v(-17.3, 40)]]) {
      const marks = m.referenceMarks({}, near);
      seen.add(marks.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('|'));
      const r = evaluateFlapAttempt('limberg', 'practica', { marks }, act());
      expect(r.score).toBeGreaterThanOrEqual(96);
    }
    expect(seen.size).toBe(4);
  });
  it('rechaza un diseño malo', () => {
    const r = evaluateFlapAttempt('limberg', 'practica', { marks: [v(5, -12), v(18, -14)] }, act());
    expect(r.score).toBeLessThan(55);
    expect(r.errorCount).toBeGreaterThan(2);
  });
  it('la transferencia es una rotación rígida que lleva el colgajo sobre el defecto', () => {
    const m = FLAP_MODELS['limberg'];
    const d = m.design(m.referenceMarks({}), {})!;
    const moved = applyToPoly(d.pieces[0].poly, d.pieces[0].transform);
    expect(coverage(m.caseDef({}).defect, [moved])).toBeGreaterThan(0.99);
  });
});

describe('Z-plastia', () => {
  it('el factor de alargamiento es √(5 − 4 cos θ) y vale √3 a 60°', () => {
    expect(zFactor(60)).toBeCloseTo(Math.sqrt(3), 10);
    expect(zFactor(30)).toBeCloseTo(Math.sqrt(5 - 4 * Math.cos(rad(30))), 10);
    expect(zFactor(45)).toBeCloseTo(Math.sqrt(5 - 4 * Math.cos(rad(45))), 10);
  });
  it('la distancia entre puntas de la referencia coincide con el factor', () => {
    for (const a of [30, 45, 60]) {
      const m = FLAP_MODELS['z-plastia'];
      const [t1, t2] = m.referenceMarks({ angle: a });
      expect(dist(t1, t2) / 20).toBeCloseTo(zFactor(a), 6);
    }
  });
  it('en evaluación el caso es siempre 60° aunque el cliente pida otro', () => {
    expect(effectiveParams('z-plastia', 'evaluacion', { angle: 30 }).angle).toBe(60);
    expect(effectiveParams('z-plastia', 'practica', { angle: 30 }).angle).toBe(30);
    expect(effectiveParams('z-plastia', 'practica', { angle: 33 }).angle).toBe(60);
  });
  it('los triángulos girados 180° alrededor del centro del eje se intercambian', () => {
    const m = FLAP_MODELS['z-plastia'];
    const d = m.design(m.referenceMarks({ angle: 60 }), { angle: 60 })!;
    const t1 = d.pieces[0].poly;
    const moved = t1.map((p) => rotate(p, Math.PI, v(0, 0)));
    expect(dist(moved[2], d.pieces[1].poly[2])).toBeLessThan(1e-9);
  });
  it('rechaza ramas desiguales y no paralelas', () => {
    const r = evaluateFlapAttempt('z-plastia', 'practica', { marks: [v(-4, 14), v(14, 3)] }, act());
    expect(r.score).toBeLessThan(60);
  });
});

describe('puntaje', () => {
  it('una entrega vacía vale 0 y el puntaje está acotado entre 0 y 100', () => {
    const e = evaluateFlapAttempt('avance', 'practica', { marks: [] }, [{ t: 'revisar' }]);
    expect(e.score).toBe(0);
    const worst = evaluateFlapAttempt('avance', 'practica', { marks: [v(70, 70), v(-70, 70)] }, [{ t: 'mover' }, { t: 'mover' }, { t: 'mover' }]);
    expect(worst.score).toBeGreaterThanOrEqual(0);
    expect(worst.score).toBeLessThanOrEqual(100);
  });
  it('pesos: 0,22 / 0,43 / 0,25 / 0,10', () => {
    const steps = [{ id: 'a', label: 'a', done: true }, { id: 'b', label: 'b', done: true }];
    const mk = (score: number) => ({ id: 'x', label: 'x', unit: '', measured: 0, target: 0, error: 0, full: 1, zero: 2, score, achieved: score >= 0.8, advice: '', area: '' });
    const s = computeScore({ steps, controls: [mk(1)], closure: 1, jumps: 0, help: 0, empty: false });
    expect(s.score).toBe(100);
    const half = computeScore({ steps, controls: [mk(0)], closure: 0, jumps: 0, help: 0, empty: false });
    expect(half.score).toBeCloseTo(32, 5); // 22 + 10
  });
  it('un salto resta 0,34 a la parte de secuencia, con suelo 0', () => {
    const steps = [{ id: 'a', label: 'a', done: true }];
    const c = [{ id: 'x', label: 'x', unit: '', measured: 0, target: 0, error: 0, full: 1, zero: 2, score: 1, achieved: true, advice: '', area: '' }];
    const j1 = computeScore({ steps, controls: c, closure: 1, jumps: 1, help: 0, empty: false });
    expect(j1.sequence).toBeCloseTo(66, 5);
    const j9 = computeScore({ steps, controls: c, closure: 1, jumps: 9, help: 0, empty: false });
    expect(j9.sequence).toBe(0);
  });
  it('sin pasos ni saltos la secuencia vale 0', () => {
    const r = computeScore({ steps: [{ id: 'a', label: 'a', done: false }], controls: [], closure: 0, jumps: 0, help: 0, empty: false });
    expect(r.sequence).toBe(0);
  });
});

describe('reducer de sesión', () => {
  it('saltarse la revisión o simular antes de confirmar cuenta como salto', () => {
    expect(replay([{ t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }]).jumps).toBe(1);
    expect(replay([{ t: 'revisar' }, { t: 'marcar' }, { t: 'mover' }]).jumps).toBe(1);
    expect(replay([{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }]).jumps).toBe(0);
  });
  it('corregir el diseño antes de entregar no es un salto', () => {
    const s = replay([{ t: 'revisar' }, { t: 'marcar' }, { t: 'marcar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }]);
    expect(s.jumps).toBe(0);
  });
  it('la ayuda se registra y no cambia el puntaje', () => {
    const m = getFlapModel('avance')!;
    const marks = m.referenceMarks({});
    const a = evaluateFlapAttempt('avance', 'practica', { marks }, act());
    const b = evaluateFlapAttempt('avance', 'practica', { marks }, [{ t: 'revisar' }, { t: 'ayuda' }, { t: 'ayuda' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }]);
    expect(b.helpUsed).toBe(2);
    expect(b.score).toBe(a.score);
  });
});
