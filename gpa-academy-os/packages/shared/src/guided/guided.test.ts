import { describe, expect, it } from 'vitest';
import { FLAP_MODELS, getFlapModel, effectiveParams } from '../flaps';
import { v } from '../geometry/math';
import { donorClosure, closingHull, closureStitches, transferDrag, advanceTrace, buildHeightField, makeFrame, nearestOnPolyline, polyLength, polyUpTo, sampleSurface, stitchTargets, toWorld, fromWorld } from './index';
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

describe('dirección de la incisión', () => {
  it('en todos los colgajos la incisión se recorre en el mismo sentido en que se mueve el colgajo', () => {
    for (const id of Object.keys(FLAP_MODELS)) {
      const m = getFlapModel(id)!, params = effectiveParams(id, 'guiado');
      const d = m.design(m.referenceMarks(params), params)!;
      d.incisions.forEach((line, i) => {
        const t = (d.pieces[i] ?? d.pieces[0]).transform;
        const closed = Math.hypot(line[0].x - line[line.length - 1].x, line[0].y - line[line.length - 1].y) < 1e-6;
        if (t.kind === 'translate') {
          if (!closed) expect((line[line.length - 1].x - line[0].x) * t.vec.x + (line[line.length - 1].y - line[0].y) * t.vec.y, `${id} avance`).toBeGreaterThanOrEqual(0);
        } else if (closed) {
          let a = 0; const q = line.slice(0, -1);
          for (let k = 0; k < q.length; k++) { const p0 = q[k], p1 = q[(k + 1) % q.length]; a += p0.x * p1.y - p1.x * p0.y; }
          if (a !== 0) expect(Math.sign(a), `${id} lazo`).toBe(Math.sign(t.angle));
        } else {
          let w = 0, ok = true;
          for (let k = 0; k < line.length; k++) {
            if (Math.hypot(line[k].x - t.pivot.x, line[k].y - t.pivot.y) < 1) { ok = false; break; }
            if (k) { let dd = Math.atan2(line[k].y - t.pivot.y, line[k].x - t.pivot.x) - Math.atan2(line[k - 1].y - t.pivot.y, line[k - 1].x - t.pivot.x); while (dd > Math.PI) dd -= 2 * Math.PI; while (dd <= -Math.PI) dd += 2 * Math.PI; w += dd; }
          }
          if (ok && Math.abs(w) > 0.2) expect(Math.sign(w), `${id} giro`).toBe(Math.sign(t.angle));
        }
      });
    }
  });
  it('el colgajo de rotación se corta de la punta del arco hacia el defecto (mismo sentido que el giro)', () => {
    const m = getFlapModel('rotacion')!, p = effectiveParams('rotacion', 'guiado');
    const d = m.design(m.referenceMarks(p), p)!;
    const inc = d.incisions[0];
    expect(inc[0].x).toBeLessThan(-10);        // empieza en la punta del arco (lado lejano)
    expect(inc[inc.length - 1].y).toBeGreaterThan(10); // termina junto al borde del defecto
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

describe('guion con cierre del defecto donante', () => {
  it('si queda piel abierta se añade el paso «Cierra el defecto donante» antes de suturar', () => {
    const id = 'rotacion', m = getFlapModel(id)!, p = effectiveParams(id, 'guiado');
    const d = m.design(m.referenceMarks(p), p)!;
    const open = buildGuidedScript(m.caseDef(p), d, 10, true).map((x) => x.kind);
    expect(open).toEqual(['caso', 'plan', 'plan', 'plan', 'incision', 'levantar', 'transponer', 'cerrar', 'suturar', 'control']);
    expect(buildGuidedScript(m.caseDef(p), d, 10, false).map((x) => x.kind)).not.toContain('cerrar');
  });
  it('en todos los colgajos con piel abierta hay línea de cierre y puntos; ninguno deja un cierre sin suturas', () => {
    for (const id of Object.keys(FLAP_MODELS)) {
      const m = getFlapModel(id)!, p = effectiveParams(id, 'guiado');
      const c = donorClosure(m.design(m.referenceMarks(p), p)!);
      if (c) { expect(closureStitches(c, 6).length, id).toBeGreaterThanOrEqual(2); expect(c.half, id).toBeGreaterThan(0); }
    }
  });
});

describe('cierre del defecto donante', () => {
  const closureOf = (id: string) => { const m = getFlapModel(id)!, p = effectiveParams(id, 'guiado'); return donorClosure(m.design(m.referenceMarks(p), p)!); };
  it('la rotación deja piel abierta (hay que cerrarla); la Z-plastia no (los triángulos se intercambian)', () => {
    const r = closureOf('rotacion')!;
    expect(r).not.toBeNull();
    expect(r.half).toBeGreaterThan(3);
    expect(closureOf('z-plastia')).toBeNull();
  });
  it('el contorno se cierra en una línea y la línea de cierre lleva puntos de sutura', () => {
    const r = closureOf('rotacion')!;
    const full = closingHull(r, 1);
    const w = Math.max(...full.map((q) => Math.abs((q.x - r.center.x) * r.minor.x + (q.y - r.center.y) * r.minor.y)));
    expect(w).toBeLessThan(1e-9);
    const open = closingHull(r, 0);
    open.forEach((q, i) => { expect(q.x).toBeCloseTo(r.hull[i].x, 6); expect(q.y).toBeCloseTo(r.hull[i].y, 6); });
    const st = closureStitches(r, 6);
    expect(st.length).toBeGreaterThanOrEqual(2);
  });
});
