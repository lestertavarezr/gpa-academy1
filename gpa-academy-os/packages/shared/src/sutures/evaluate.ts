import { bandScore, computeScore, feedbackFrom, makeControl } from '../common/score';
import { replay } from '../common/session';
import type { AttemptEvaluation, Control, EvalResult, Mode, SessionAction } from '../common/types';
import { clamp, deg, dist, polylineLength, v, type Vec2 } from '../geometry/math';
import { EDGE, GAP0, WOUND_HALF, edgeDistance, sideOf } from './geometry';
import { aggControl, countCrossings, wrapDeg } from './extras';
import { checkKnot, KNOT_LABEL, KNOT_TURNS } from './knot';
import { loopCountOf, sutureSteps } from './session';
import { SUTURE_SPECS, referenceSubmission } from './specs';
import type { KnotKind, KnotTurn, SPass, SutureCaseDef, SutureSpec, SutureSubmission } from './types';

export const getSutureSpec = (id: string): SutureSpec | undefined => SUTURE_SPECS[id];

export function effectiveKnot(spec: SutureSpec, mode: Mode, requested?: KnotKind): KnotKind {
  if (!spec.knotChoice) return spec.knot;
  if (mode === 'evaluacion') return 'surgeon';
  return requested === 'square' ? 'square' : 'surgeon';
}

export function sanitizeSubmission(raw: unknown, spec: SutureSpec): SutureSubmission {
  const r = (raw ?? {}) as Partial<SutureSubmission>;
  const num = (x: unknown, lo: number, hi: number, d = 0) => { const n = Number(x); return Number.isFinite(n) ? clamp(n, lo, hi) : d; };
  const pt = (p: unknown): Vec2 => ({ x: num((p as Vec2)?.x, -80, 80), y: num((p as Vec2)?.y, -80, 80) });
  const maxPasses = spec.passes.length + 2;
  const passes: SPass[] = (Array.isArray(r.passes) ? r.passes : []).slice(0, maxPasses).map((p) => ({ entry: pt(p?.entry), exit: pt(p?.exit), angle: num(p?.angle, 0, 90, 90), depth: num(p?.depth, 0, 12, 3) }));
  const loops = (Array.isArray(r.loops) ? r.loops : []).map((n) => Math.trunc(Number(n))).filter((n) => Number.isFinite(n) && n >= 0 && n < maxPasses).slice(0, 12);
  const approach = r.approach === null || r.approach === undefined || !Number.isFinite(Number(r.approach)) ? null : clamp(Number(r.approach), -5, 15);
  const kinds = ['simple', 'doble', 'bucle'];
  const knot: KnotTurn[] = (Array.isArray(r.knot) ? r.knot : []).slice(0, 8).filter((t) => kinds.includes(t?.kind)).map((t) => ({ kind: t.kind, dir: t.dir === -1 ? -1 : 1 }));
  return { passes, loops: [...new Set(loops)], approach, knot, params: r.params?.knot ? { knot: r.params.knot } : undefined };
}

const EMPTY_ERR = null;

function lineControls(spec: SutureSpec, sub: SutureSubmission): Control[] {
  const N = spec.passes.length;
  const U = (i: number): SPass | undefined => sub.passes[i];
  const per = <T,>(f: (s: (typeof spec.passes)[number], u: SPass, i: number) => T): (T | null)[] => spec.passes.map((s, i) => (U(i) ? f(s, U(i)!, i) : EMPTY_ERR));
  const first = U(0), s0 = spec.passes[0];
  const controls: Control[] = [];
  controls.push(makeControl({ id: 'cantidad', label: 'Cantidad de pasadas', unit: '', measured: sub.passes.length, target: N, full: 0, zero: 2, area: 'Planificación de las pasadas', advice: `La técnica pide ${N} pasada${N === 1 ? '' : 's'}; se registraron ${sub.passes.length}.` }));
  controls.push(aggControl({ id: 'cruce', label: 'Cruce o lado de cada pasada', unit: '', full: 0, zero: 1, area: 'Trayecto de la aguja', advice: 'Alguna pasada cruza la herida cuando debía quedarse del mismo lado, o al revés.', errors: per((s, u) => (s.cross === (sideOf(u.entry) !== sideOf(u.exit)) ? 0 : 1)) }));
  if (N > 1) controls.push(aggControl({ id: 'lado', label: 'Patrón de lados (ida/regreso, alternancia)', unit: '', full: 0, zero: 1, area: 'Patrón lejos/cerca o ida/regreso', advice: 'El orden de los lados de entrada no sigue el patrón de la figura (ida y regreso o alternancia).', errors: per((s, u, i) => (i === 0 || !first ? 0 : sideOf(u.entry) * sideOf(first.entry) === s.dir * s0.dir ? 0 : 1)) }));
  controls.push(aggControl({ id: 'borde', label: 'Distancia al borde (entrada y salida)', unit: 'mm', full: 1.2, zero: 5, area: 'Distancia al borde', advice: 'La distancia al borde no coincide con la de la figura en alguna pasada.', errors: per((s, u) => (Math.abs(edgeDistance(u.entry) - s.dEntry) + Math.abs(edgeDistance(u.exit) - s.dExit)) / 2) }));
  const symIdx = spec.passes.map((s, i) => (s.cross && s.dEntry === s.dExit ? i : -1)).filter((i) => i >= 0);
  if (symIdx.length) controls.push(aggControl({ id: 'simetria', label: 'Simetría entrada-salida', unit: 'mm', full: 1.2, zero: 4, area: 'Simetría', advice: 'Entrada y salida no quedan a la misma distancia del borde; la pasada es asimétrica.', errors: symIdx.map((i) => (U(i) ? Math.abs(edgeDistance(U(i)!.entry) - edgeDistance(U(i)!.exit)) : EMPTY_ERR)) }));
  controls.push(aggControl({ id: 'trayecto', label: 'Trayecto a lo largo de la herida', unit: 'mm', full: 1.5, zero: 6, area: 'Trayecto de la aguja', advice: 'El recorrido de alguna pasada a lo largo de la herida se aleja del de la figura.', errors: per((s, u) => Math.abs(u.exit.x - u.entry.x - s.dx)) }));
  if (N > 1) controls.push(aggControl({ id: 'espaciado', label: 'Espaciado entre pasadas', unit: 'mm', full: 1.5, zero: 6, area: 'Espaciado', advice: 'La separación entre pasadas no es la de la figura.', errors: per((s, u, i) => (i === 0 || !first ? 0 : Math.abs(u.entry.x - first.entry.x - (s.x - s0.x)))) }));
  controls.push(aggControl({ id: 'angulo', label: 'Ángulo de entrada del modelo', unit: '°', full: 6, zero: 30, area: 'Ángulo de la aguja', advice: 'El ángulo del modelo difiere del de la figura en alguna pasada.', errors: per((s, u) => Math.abs(u.angle - s.angle)) }));
  controls.push(aggControl({ id: 'profundidad', label: 'Profundidad del modelo', unit: 'mm', full: 0.6, zero: 3, area: 'Profundidad', advice: 'La profundidad del modelo difiere de la de la figura en alguna pasada.', errors: per((s, u) => Math.abs(u.depth - s.depth)) }));
  if (spec.crossings !== undefined) {
    const n = countCrossings(sub.passes.slice(0, N).map((p) => ({ a: p.entry, b: p.exit })));
    controls.push(makeControl({ id: 'cruces', label: 'Cruces entre segmentos de pasada', unit: '', measured: sub.passes.length >= N ? n : null, target: spec.crossings, full: 0, zero: 2, area: 'Trayecto de la aguja', advice: `Los segmentos de las pasadas deben cruzarse ${spec.crossings} vez${spec.crossings === 1 ? '' : 'es'}; ahora se cruzan ${n}.` }));
  }
  const loops = loopCountOf(spec);
  if (loops > 0) {
    const need = spec.passes.map((p, i) => (p.loop ? i : -1)).filter((i) => i >= 0);
    controls.push(aggControl({ id: 'bloqueos', label: 'Bucles de bloqueo', unit: '', full: 0, zero: 1, area: 'Bloqueos', advice: 'Falta pasar por el bucle después de alguna pasada que lo exige.', errors: need.map((i) => (sub.loops.includes(i) ? 0 : 1)) }));
  }
  return controls;
}

function circleControls(spec: SutureSpec, sub: SutureSubmission): Control[] {
  const c = spec.circle!;
  const N = spec.passes.length;
  const ang = (p: Vec2) => deg(Math.atan2(p.y, p.x));
  const per = <T,>(f: (u: SPass, i: number) => T): (T | null)[] => spec.passes.map((_, i) => (sub.passes[i] ? f(sub.passes[i], i) : null));
  const a0 = sub.passes[0] ? ang(sub.passes[0].entry) : 0;
  return [
    makeControl({ id: 'cantidad', label: 'Cantidad de pasadas', unit: '', measured: sub.passes.length, target: N, full: 0, zero: 2, area: 'Planificación de las pasadas', advice: `La técnica pide ${N} pasadas; se registraron ${sub.passes.length}.` }),
    aggControl({ id: 'radio', label: `Radio de la bolsa (${c.radius} mm)`, unit: 'mm', full: 1.2, zero: 5, area: 'Trazado del círculo', advice: `Las pasadas deben seguir el círculo de ${c.radius} mm de radio de la figura.`, errors: per((u) => (Math.abs(Math.hypot(u.entry.x, u.entry.y) - c.radius) + Math.abs(Math.hypot(u.exit.x, u.exit.y) - c.radius)) / 2) }),
    aggControl({ id: 'espaciado', label: `Separación angular (${c.step}°)`, unit: '°', full: 10, zero: 40, area: 'Espaciado', advice: `Las pasadas deben separarse ${c.step}° a lo largo del círculo.`, errors: per((u, i) => (i === 0 ? 0 : Math.abs(wrapDeg(ang(u.entry) - a0 - i * c.step)))) }),
    aggControl({ id: 'arco', label: `Arco de cada pasada (${c.arc}°)`, unit: '°', full: 10, zero: 40, area: 'Trayecto de la aguja', advice: `Cada pasada debe recorrer unos ${c.arc}° del círculo.`, errors: per((u) => Math.abs(wrapDeg(ang(u.exit) - ang(u.entry)) - c.arc)) }),
    aggControl({ id: 'angulo', label: 'Ángulo de entrada del modelo', unit: '°', full: 6, zero: 30, area: 'Ángulo de la aguja', advice: 'El ángulo del modelo difiere del de la figura.', errors: per((u, i) => Math.abs(u.angle - spec.passes[i].angle)) }),
    aggControl({ id: 'profundidad', label: 'Profundidad del modelo', unit: 'mm', full: 0.6, zero: 3, area: 'Profundidad', advice: 'La profundidad del modelo difiere de la de la figura.', errors: per((u, i) => Math.abs(u.depth - spec.passes[i].depth)) }),
  ];
}

export function sutureEval(spec: SutureSpec, sub: SutureSubmission, knot: KnotKind): EvalResult {
  const N = spec.passes.length;
  const controls: Control[] = N === 0 ? [] : spec.layout === 'circle' ? circleControls(spec, sub) : lineControls(spec, sub);
  const kc = checkKnot(knot, sub.knot);
  const need = KNOT_TURNS[knot];
  controls.push(makeControl({ id: 'nudo', label: KNOT_LABEL[knot], unit: '', measured: sub.knot.length === 0 ? null : kc.ok ? 1 : 0, target: 1, full: 0, zero: 1, area: 'Nudos', advice: kc.message }));
  controls.push(makeControl({ id: 'vueltas', label: 'Vueltas del nudo', unit: '', measured: sub.knot.length, target: need, full: 0, zero: 2, area: 'Nudos', advice: `El ${KNOT_LABEL[knot].toLowerCase()} lleva ${need} vueltas; se registraron ${sub.knot.length}.` }));
  let closure: number, label: string, detail: string;
  if (spec.approach) {
    if (sub.approach === null) { closure = 0; label = 'Aproximación de los bordes'; detail = 'No se registró el acercamiento de los bordes.'; }
    else {
      const gap = GAP0 - sub.approach;
      closure = bandScore(Math.abs(gap), 0.6, 3.5);
      label = 'Aproximación de los bordes';
      detail = `Separación final de ${gap.toFixed(1)} mm (banda media: ±0,6 mm). ${gap > 0.6 ? 'Quedan separados.' : gap < -0.6 ? 'Los bordes se superponen en el dibujo.' : 'Bordes enfrentados.'} No está en newtons: es un índice del dibujo.`;
    }
  } else if (N > 0) {
    closure = Math.min(1, sub.passes.length / N); label = 'Pasadas completadas'; detail = `${Math.min(sub.passes.length, N)} de ${N} pasadas hechas (esta técnica no registra acercamiento de bordes).`;
  } else {
    closure = Math.min(1, sub.knot.length / need); label = 'Vueltas completadas'; detail = `${Math.min(sub.knot.length, need)} de ${need} vueltas del nudo.`;
  }
  return { controls, closure, closureLabel: label, closureDetail: detail };
}

/** Evaluación completa de un intento de sutura (autoridad en el servidor). */
export function evaluateSutureAttempt(id: string, mode: Mode, submission: unknown, actions: SessionAction[]): AttemptEvaluation {
  const spec = getSutureSpec(id);
  if (!spec) throw new Error(`Sutura desconocida: ${id}`);
  const raw = submission as { params?: { knot?: KnotKind } } | undefined;
  const knot = effectiveKnot(spec, mode, raw?.params?.knot);
  const sub = sanitizeSubmission(submission, spec);
  const st = replay(actions);
  const ev = sutureEval(spec, sub, knot);
  const steps = sutureSteps(spec, sub, st, knot);
  const empty = sub.passes.length === 0 && sub.knot.length === 0;
  const breakdown = computeScore({ steps, controls: ev.controls, closure: ev.closure, jumps: st.jumps, help: st.help, empty });
  const { feedback, areas } = empty ? { feedback: ['La entrega está vacía: no se registró ninguna pasada ni vuelta.'], areas: ['Planificación de las pasadas'] } : feedbackFrom(ev.controls, ev.closure, ev.closureLabel, st.jumps);
  return { ...breakdown, checks: ev.controls, steps, areasToImprove: areas, feedback, closureLabel: ev.closureLabel, closureDetail: ev.closureDetail, empty };
}

export function sutureCaseDef(id: string, mode: Mode, requestedKnot?: KnotKind): SutureCaseDef | null {
  const spec = getSutureSpec(id);
  if (!spec) return null;
  const knot = effectiveKnot(spec, mode, requestedKnot);
  const reference = referenceSubmission(spec, knot);
  const steps = sutureSteps(spec, reference, { reviewed: true, marked: true, confirmed: true, moved: true, jumps: 0, help: 0 }, knot).map(({ id: i, label }) => ({ id: i, label }));
  const circle = spec.layout === 'circle';
  return {
    id, title: id, instruction: spec.instruction, hint: spec.hint, layout: spec.layout, passCount: spec.passes.length, loopCount: loopCountOf(spec), knot,
    knotChoices: spec.knotChoice && mode !== 'evaluacion' ? ['surgeon', 'square'] : undefined, approach: spec.approach, tissue: spec.tissue ?? 'piel',
    wound: { half: WOUND_HALF, gap: GAP0 }, reference, steps,
    view: circle ? { cx: 0, cy: 0, half: 14 } : { cx: 0, cy: 0, half: spec.tissue === 'tendon' ? 32 : Math.max(26, ...spec.passes.map((p) => EDGE + p.dEntry + 4)) },
  };
}
void v; void dist; void polylineLength;
