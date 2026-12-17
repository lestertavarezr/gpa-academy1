import { describe, expect, it } from 'vitest';
import { FLAP_CATALOG, FLAP_MODELS, evaluateFlapAttempt, zFactor, getFlapModel, effectiveParams, applyToPoly, donorClosure } from '../index';
import { coverage, deg, dist, rad, rotate, v, polygonArea, type Vec2 } from '../geometry/math';
import { computeScore } from '../common/score';
import { replay } from '../common/session';

const FULL = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }] as const;
const act = () => FULL.map((a) => ({ ...a })) as never;

describe('catálogo de colgajos', () => {
  it('tiene 26 interactivos y 13 de catálogo, todos con modelo si son interactivos', () => {
    expect(FLAP_CATALOG.filter((f) => f.interactive)).toHaveLength(26);
    expect(FLAP_CATALOG.filter((f) => !f.interactive)).toHaveLength(13);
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
  describe('transposición', () => {
    const final = (marks: Vec2[], angle: number) => {
      const m = FLAP_MODELS['z-plastia'];
      const d = m.design(marks, { angle })!;
      return { d, polys: d.pieces.map((p) => applyToPoly(p.poly, p.transform, 1)) };
    };
    const ref = (a: number, mirror = false) => {
      const m = FLAP_MODELS['z-plastia'];
      const [t1, t2] = m.referenceMarks({ angle: a });
      return mirror ? [v(t1.x, -t1.y), v(t2.x, -t2.y)] : [t1, t2];
    };
    for (const a of [30, 45, 60]) {
      for (const mirror of [false, true]) {
        it(`${a}°${mirror ? ' (en espejo)' : ''}: los dos colgajos quedan unidos por sus ramas, sin solaparse y con el eje alargado`, () => {
          const { d, polys } = final(ref(a, mirror), a);
          const L = 20;
          // Cada colgajo conserva su forma (movimiento rígido).
          d.pieces.forEach((p, i) => p.poly.forEach((q, j) => expect(dist(q, p.poly[(j + 1) % 3])).toBeCloseTo(dist(polys[i][j], polys[i][(j + 1) % 3]), 9)));
          // Comparten un lado completo (la rama de uno suturada a la del otro): el eje nuevo, de longitud L.
          const shared = polys[0].flatMap((p, i) => polys[0].map((q, j) => [i, j] as const).filter(([x, y]) => x < y).map(([i2, j2]) => [polys[0][i2], polys[0][j2]] as const)).filter(([p1, p2]) => polys[1].some((q1) => dist(q1, p1) < 1e-6) && polys[1].some((q2) => dist(q2, p2) < 1e-6));
          expect(shared.length).toBe(1);
          expect(dist(shared[0][0], shared[0][1])).toBeCloseTo(L, 6);
          // Sin solapamiento y con el área del paralelogramo original.
          const area = d.pieces.reduce((s, p) => s + Math.abs(polygonArea(p.poly)), 0);
          expect(polys.reduce((s, q) => s + Math.abs(polygonArea(q)), 0)).toBeCloseTo(area, 9);
          expect(coverage(polys[0], [polys[1]])).toBeLessThan(0.01);
          // El contorno del conjunto transpuesto es el contorno final del lecho, y su diagonal larga (sobre el eje original) mide L·√(5−4cosθ).
          const to = d.skin!.to;
          const xs = to.map((p) => p.x), ys = to.map((p) => p.y);
          expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(L * zFactor(a), 6);
          expect(Math.abs(Math.max(...ys) + Math.min(...ys))).toBeLessThan(1e-6);
          polys.flat().forEach((p) => expect(to.some((q) => dist(p, q) < 1e-6)).toBe(true));
          // El lecho parte del paralelogramo del diseño y llega al contorno final con el mismo área.
          expect(Math.abs(polygonArea(d.skin!.from))).toBeCloseTo(area, 9);
          expect(Math.abs(polygonArea(to))).toBeCloseTo(area, 9);
          // Giro de cada colgajo: a 60° el eje nuevo queda perpendicular al original.
          if (a === 60) expect(Math.abs(shared[0][0].x - shared[0][1].x)).toBeLessThan(1e-6);
        });
      }
    }
    it('el giro de los dos colgajos es el mismo y cada uno gira alrededor de su propio punto (no 180° alrededor del centro)', () => {
      const { d } = final(ref(60), 60);
      const [t1, t2] = d.pieces.map((p) => p.transform);
      if (t1.kind !== 'rotate' || t2.kind !== 'rotate') throw new Error('debe girar');
      expect(Math.abs(deg(t1.angle))).toBeCloseTo(30, 6);
      expect(t2.angle).toBeCloseTo(t1.angle, 9);
      expect(dist(t1.pivot, t2.pivot)).toBeGreaterThan(10);
    });
    it('incisión en Z con las puntas asignadas a su propio extremo aun con ángulos pequeños', () => {
      const m = FLAP_MODELS['z-plastia'];
      const d = m.design(m.referenceMarks({ angle: 30 }), { angle: 30 })!;
      const [tp, P, Q, tq] = d.incisions[0];
      expect(dist(tp, P)).toBeCloseTo(20, 6);
      expect(dist(tq, Q)).toBeCloseTo(20, 6);
    });
    it('los colgajos se rotulan A (superior) y B (inferior) y el plan lleva dos arcos de ángulo', () => {
      const { d } = final(ref(60), 60);
      expect(d.pieces.map((p) => p.tag).sort()).toEqual(['A', 'B']);
      expect(d.arcs!.map((x) => x.label)).toEqual(['60°', '60°']);
    });
    it('no hay defecto donante que cerrar: el lecho se cierra al deformarse la piel vecina', () => {
      const { d } = final(ref(60), 60);
      expect(donorClosure(d)).toBeNull();
    });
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
