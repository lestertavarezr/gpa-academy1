import { describe, expect, it } from 'vitest';
import { FLAP_MODELS, getFlapModel, effectiveParams } from '../flaps';
import { v } from '../geometry/math';
import { transferDrag, advanceTrace, buildHeightField, makeFrame, nearestOnPolyline, polyLength, polyUpTo, sampleSurface, stitchTargets, toWorld, fromWorld } from './index';
import { buildGuidedScript, quickCheckFor } from './script';

/** Malla sintética: plano z = 0.2·x con 2 triángulos por celda. */
function grid(n = 20, half = 2) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = -half + (2 * half * i) / n, y = -half + (2 * half * j) / n;
    pos.push(x, y, 0.2 * x); nor.push(-0.2, 0, 1); uv.push(i / n, j / n);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  return { pos, nor, uv, idx };
}

describe('mapa de alturas', () => {
  it('reproduce un plano inclinado en su marco tangente', () => {
    const g = grid();
    const frame = makeFrame(g.pos, g.nor, [0, 0, 0], [0, 1, 0], 0.5);
    expect(frame.n[2]).toBeGreaterThan(0.97);
    const f = buildHeightField(g.pos, g.uv, g.idx, frame, 1, 64);
    const s = sampleSurface(f, 0.3, 0.2);
    expect(Math.abs(s.z)).toBeLessThan(0.02);
    expect(s.u).toBeGreaterThan(0.5);
  });
  it('toWorld y fromWorld son inversas', () => {
    const frame = makeFrame(grid().pos, grid().nor, [0, 0, 0]);
    const p = toWorld(frame, 0.4, -0.3, 0.1);
    const q = fromWorld(frame, p);
    expect(q[0]).toBeCloseTo(0.4, 6); expect(q[1]).toBeCloseTo(-0.3, 6); expect(q[2]).toBeCloseTo(0.1, 6);
  });
});

describe('gestos', () => {
  const path = [v(0, 0), v(10, 0), v(10, 10)];
  it('mide y recorta polilíneas', () => {
    expect(polyLength(path)).toBe(20);
    expect(polyLength(polyUpTo(path, 15))).toBeCloseTo(15, 6);
    expect(nearestOnPolyline(path, v(5, 2)).s).toBeCloseTo(5, 6);
  });
  it('el corte avanza solo cerca del trazo y nunca retrocede ni salta', () => {
    expect(advanceTrace(path, 0, v(3, 1))).toBeCloseTo(3, 6);
    expect(advanceTrace(path, 3, v(3, 9))).toBe(3);
    expect(advanceTrace(path, 3, v(1, 0))).toBe(3);
    expect(advanceTrace(path, 0, v(20, 20), 3.5, 7)).toBe(0); // lejos del trazo
    expect(advanceTrace(path, 0, v(10, 8), 3.5, 7)).toBe(0); // no se salta un tramo sin recorrerlo
    expect(advanceTrace(path, 14, v(10, 8), 3.5, 7)).toBeCloseTo(18, 6);
  });
  it('reparte puntos de sutura con normal hacia fuera', () => {
    const sq = [v(0, 0), v(20, 0), v(20, 20), v(0, 20)];
    const t = stitchTargets([sq], 7, 12);
    expect(t.length).toBeGreaterThanOrEqual(8);
    for (const s of t) expect(s.normal.x ** 2 + s.normal.y ** 2).toBeCloseTo(1, 6);
    const bottom = t.find((s) => s.p.y === 0)!;
    expect(bottom.normal.y).toBeLessThan(0);
  });
});

describe('arrastre de colgajos', () => {
  it('el giro acumula el ángulo recorrido, es reversible y no pasa de 0..1', () => {
    const t = { kind: 'rotate' as const, pivot: v(0, 0), angle: Math.PI };
    const drag = transferDrag(t, 0, v(10, 0));
    expect(drag(v(0, 10))).toBeCloseTo(0.5, 6);      // 90° de 180°
    expect(drag(v(10, 0))).toBeCloseTo(0, 6);        // volver atrás deshace
    expect(drag(v(0, 10))).toBeCloseTo(0.5, 6);
    expect(drag(v(-10, 0.01))).toBeCloseTo(1, 2);    // casi 180°
    expect(drag(v(0, -10))).toBe(1);                  // no pasa de 1 aunque siga girando
  });
  it('el avance proyecta el desplazamiento sobre el vector', () => {
    const t = { kind: 'translate' as const, vec: v(10, 0) };
    const drag = transferDrag(t, 0.2, v(0, 0));
    expect(drag(v(5, 3))).toBeCloseTo(0.7, 6);
    expect(drag(v(-50, 0))).toBe(0);
    expect(drag(v(50, 0))).toBe(1);
  });
});

describe('guion guiado', () => {
  it('todos los colgajos interactivos tienen diseño de referencia y guion completo', () => {
    for (const id of Object.keys(FLAP_MODELS)) {
      const model = getFlapModel(id)!;
      const params = effectiveParams(id, 'guiado');
      const def = model.caseDef(params);
      const marks = model.referenceMarks(params);
      const design = model.design(marks, params);
      expect(design, id).not.toBeNull();
      const steps = buildGuidedScript(def, design!, 6);
      expect(steps.map((s) => s.kind)).toEqual(['caso', 'plan', 'plan', 'plan', 'incision', 'levantar', 'transponer', 'suturar', 'control']);
      expect(steps.every((s) => s.text.length > 10 && s.why.length > 10)).toBe(true);
    }
  });
  it('las preguntas de comprobación tienen exactamente una respuesta correcta', () => {
    for (const id of ['z-plastia', 'rotacion']) {
      const q = quickCheckFor(id)!;
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
    }
    expect(quickCheckFor('limberg')).toBeNull();
  });
});
