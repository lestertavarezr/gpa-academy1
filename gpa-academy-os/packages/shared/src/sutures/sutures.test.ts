import { describe, expect, it } from 'vitest';
import { SUTURE_CATALOG, SUTURE_SPECS, checkKnot, evaluateSutureAttempt, sutureCaseDef, referenceSubmission, effectiveKnot, countCrossings, GAP0 } from '../index';
import { v } from '../geometry/math';
import type { SessionAction } from '../common/types';
import type { SutureSubmission } from './types';

const FULL: SessionAction[] = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }];

describe('catálogo de suturas', () => {
  it('tiene 27 interactivas y 8 de catálogo, y cada interactiva tiene su especificación', () => {
    expect(SUTURE_CATALOG.filter((s) => s.interactive)).toHaveLength(27);
    expect(SUTURE_CATALOG.filter((s) => !s.interactive)).toHaveLength(8);
    for (const s of SUTURE_CATALOG) expect(Boolean(SUTURE_SPECS[s.id])).toBe(s.interactive);
  });
});

describe('diseños de referencia de suturas', () => {
  for (const s of SUTURE_CATALOG.filter((x) => x.interactive)) {
    it(`${s.id}: la referencia puntúa 100 sin errores en cada modo`, () => {
      const spec = SUTURE_SPECS[s.id];
      for (const mode of ['guiado', 'practica', 'evaluacion'] as const) {
        const knot = effectiveKnot(spec, mode);
        const sub = referenceSubmission(spec, knot);
        const r = evaluateSutureAttempt(s.id, mode, sub, FULL);
        expect(r.errorCount, `${s.id} ${mode}: ${r.checks.filter((c) => !c.achieved).map((c) => c.id).join(',')}`).toBe(0);
        expect(r.score).toBeGreaterThanOrEqual(99);
      }
    });
  }
});

describe('nudos', () => {
  it('cuadrado: dos vueltas simples de sentido opuesto', () => {
    expect(checkKnot('square', [{ kind: 'simple', dir: 1 }, { kind: 'simple', dir: -1 }]).ok).toBe(true);
  });
  it('repetir el sentido es nudo de abuela y no acredita', () => {
    const k = checkKnot('square', [{ kind: 'simple', dir: 1 }, { kind: 'simple', dir: 1 }]);
    expect(k.ok).toBe(false);
    expect(k.grandma).toBe(true);
  });
  it('cirujano: vuelta doble y luego simple de sentido contrario', () => {
    expect(checkKnot('surgeon', [{ kind: 'doble', dir: 1 }, { kind: 'simple', dir: -1 }]).ok).toBe(true);
    expect(checkKnot('surgeon', [{ kind: 'simple', dir: 1 }, { kind: 'simple', dir: -1 }]).ok).toBe(false);
    expect(checkKnot('surgeon', [{ kind: 'doble', dir: 1 }, { kind: 'simple', dir: 1 }]).grandma).toBe(true);
  });
  it('en evaluación el nudo de la técnica "nudo" es el del cirujano aunque se pida el cuadrado', () => {
    const spec = SUTURE_SPECS['nudo'];
    expect(effectiveKnot(spec, 'evaluacion', 'square')).toBe('surgeon');
    expect(effectiveKnot(spec, 'practica', 'square')).toBe('square');
    expect(effectiveKnot(spec, 'guiado')).toBe('surgeon');
  });
});

describe('geometría y puntaje de suturas', () => {
  const spec = SUTURE_SPECS['punto-simple'];
  it('una entrega vacía vale 0', () => {
    const r = evaluateSutureAttempt('punto-simple', 'practica', { passes: [], loops: [], approach: null, knot: [] }, [{ t: 'revisar' }]);
    expect(r.score).toBe(0);
    expect(r.empty).toBe(true);
  });
  it('detecta pasadas que no cruzan, asimétricas y mal espaciadas', () => {
    const ref = referenceSubmission(spec);
    const bad: SutureSubmission = { ...ref, passes: ref.passes.map((p, i) => ({ ...p, angle: 20, depth: 7, entry: v(p.entry.x + i * 2, 5), exit: v(p.exit.x, 4) })) };
    const r = evaluateSutureAttempt('punto-simple', 'practica', bad, FULL);
    const good = evaluateSutureAttempt('punto-simple', 'practica', ref, FULL);
    expect(r.score).toBeLessThan(good.score - 15);
    expect(r.errorCount).toBeGreaterThanOrEqual(5);
    const ids = r.checks.filter((c) => !c.achieved).map((c) => c.id);
    expect(ids).toContain('cruce');
    expect(r.areasToImprove.length).toBeGreaterThan(0);
  });
  it('el acercamiento usa la banda media: flojo o con solapamiento baja el cierre', () => {
    const ref = referenceSubmission(spec);
    const ok = evaluateSutureAttempt('punto-simple', 'practica', ref, FULL);
    const loose = evaluateSutureAttempt('punto-simple', 'practica', { ...ref, approach: 1 }, FULL);
    const tight = evaluateSutureAttempt('punto-simple', 'practica', { ...ref, approach: GAP0 + 3 }, FULL);
    expect(ok.closure).toBe(100);
    expect(loose.closure).toBeLessThan(50);
    expect(tight.closure).toBeLessThan(50);
  });
  it('un diseño idéntico puntúa igual en todos los modos', () => {
    const sub = referenceSubmission(spec);
    const s = (['guiado', 'practica', 'evaluacion'] as const).map((m) => evaluateSutureAttempt('punto-simple', m, sub, FULL).score);
    expect(new Set(s).size).toBe(1);
  });
  it('los saltos de secuencia restan solo a la parte de secuencia', () => {
    const sub = referenceSubmission(spec);
    const ok = evaluateSutureAttempt('punto-simple', 'practica', sub, FULL).score;
    const skip = evaluateSutureAttempt('punto-simple', 'practica', sub, [{ t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }]).score;
    expect(skip).toBeLessThan(ok);
    expect(ok - skip).toBeLessThanOrEqual(10 + 22 / 6 + 0.2);
  });
  it('la continua bloqueante exige el bucle tras cada pasada salvo la última', () => {
    const sp = SUTURE_SPECS['continua-bloqueante'];
    const ref = referenceSubmission(sp);
    expect(ref.loops).toEqual([0, 1, 2, 3]);
    const noLoops = evaluateSutureAttempt('continua-bloqueante', 'practica', { ...ref, loops: [0, 1] }, FULL);
    expect(noLoops.checks.find((c) => c.id === 'bloqueos')!.achieved).toBe(false);
  });
  it('el punto en ocho y Bunnell exigen cruces entre segmentos', () => {
    const ocho = referenceSubmission(SUTURE_SPECS['ocho']);
    expect(countCrossings(ocho.passes.map((p) => ({ a: p.entry, b: p.exit })))).toBe(1);
    const bun = referenceSubmission(SUTURE_SPECS['bunnell']);
    expect(countCrossings(bun.passes.map((p) => ({ a: p.entry, b: p.exit })))).toBe(2);
    const noCross = { ...ocho, passes: [ocho.passes[0], { ...ocho.passes[1], exit: v(15, -9), entry: v(15, 9) }] };
    expect(evaluateSutureAttempt('ocho', 'practica', noCross, FULL).checks.find((c) => c.id === 'cruces')!.achieved).toBe(false);
  });
  it('Donati y el colchonero vertical usan la misma figura; Kessler y su modificado también', () => {
    expect(SUTURE_SPECS['donati'].passes).toEqual(SUTURE_SPECS['colchonero-vertical'].passes);
    expect(SUTURE_SPECS['lejos-lejos-cerca-cerca'].passes).toEqual(SUTURE_SPECS['colchonero-vertical'].passes);
    expect(SUTURE_SPECS['kessler-modificado'].passes).toEqual(SUTURE_SPECS['kessler'].passes);
  });
  it('sanea entradas hostiles sin lanzar', () => {
    const r = evaluateSutureAttempt('punto-simple', 'practica', { passes: [{ entry: { x: 'a', y: null }, exit: { x: 1e9, y: -1e9 }, angle: 'x', depth: -5 }], loops: [1e9, -3, 'z'], approach: 'nada', knot: [{ kind: 'raro', dir: 3 }] }, [{ t: 'otra' } as never]);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});

describe('técnica "nudo" (solo vueltas): la secuencia que emite la interfaz', () => {
  // La interfaz registra "marcar" por cada vuelta, luego confirmar y "Cerrar el nudo" (mover).
  const turns = [{ kind: 'doble', dir: 1 }, { kind: 'simple', dir: -1 }];
  const acts = [{ t: 'revisar' }, { t: 'marcar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }] as const;
  it('alcanza puntaje alto en evaluación y completa todos los pasos', () => {
    const ev = evaluateSutureAttempt('nudo', 'evaluacion', { passes: [], loops: [], approach: null, knot: turns }, [...acts]);
    expect(ev.stepsCompleted).toBe(ev.stepsTotal);
    expect(ev.score).toBeGreaterThanOrEqual(95);
    expect(ev.steps.map((s) => s.label)).toContain('Cerrar el nudo');
  });
  it('sin la acción de marcar, confirmar no cuenta y el cierre de nudo se penaliza', () => {
    const ev = evaluateSutureAttempt('nudo', 'evaluacion', { passes: [], loops: [], approach: null, knot: turns }, [{ t: 'revisar' }, { t: 'confirmar' }, { t: 'mover' }]);
    expect(ev.score).toBeLessThan(95);
  });
});

describe('tejido que se dibuja bajo cada técnica', () => {
  it('Kessler y Kessler modificado se dibujan sobre un tendón seccionado; el resto sobre piel', () => {
    expect(sutureCaseDef('kessler', 'guiado')?.tissue).toBe('tendon');
    expect(sutureCaseDef('kessler-modificado', 'guiado')?.tissue).toBe('tendon');
    for (const id of Object.keys(SUTURE_SPECS).filter((i) => i !== 'kessler' && i !== 'kessler-modificado')) expect(sutureCaseDef(id, 'guiado')?.tissue, id).toBe('piel');
  });
  it('el cambio de tejido no altera la figura ni el puntaje de la referencia', () => {
    for (const id of ['kessler', 'kessler-modificado']) {
      const spec = SUTURE_SPECS[id];
      const ev = evaluateSutureAttempt(id, 'guiado', referenceSubmission(spec), [{ t: 'revisar' }, { t: 'marcar' }, { t: 'confirmar' }, { t: 'mover' }]);
      expect(ev.score).toBeGreaterThanOrEqual(99);
    }
  });
});
