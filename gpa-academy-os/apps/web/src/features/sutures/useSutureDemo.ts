import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAP0, KNOT_LABEL, KNOT_TURNS, type KnotTurn, type SPass, type SutureCaseDef, type Vec2 } from '@gpa/shared';

/** Segundos (a velocidad 1×) de cada fase de la demostración. */
const PASS_S = 2.4, APPROACH_S = 2.6, TURN_S = 1.3, END_HOLD_S = 0.8;

export interface DemoView {
  passes: SPass[];
  pending: Vec2 | null;
  loops: number[];
  approach: number;
  needleT: number | null;
  turns: KnotTurn[];
}

const turnLabel = (t: KnotTurn) => `${t.kind === 'doble' ? 'vuelta doble' : t.kind === 'bucle' ? 'bucle' : 'vuelta simple'} ${t.dir > 0 ? '↻' : '↺'}`;

/**
 * Demostración automática de la técnica: el programa hace las pasadas de referencia con la aguja, acerca los bordes y anuda.
 * Trabaja sobre una copia: no toca el intento del usuario ni registra acciones.
 */
export function useSutureDemo(def: SutureCaseDef, knotName: string) {
  const ref = def.reference;
  const passes = ref.passes;
  const nPass = passes.length;
  const approachMax = def.approach ? (ref.approach ?? GAP0) : 0;
  const nTurns = ref.knot.length;
  const total = nPass * PASS_S + (def.approach ? APPROACH_S : 0) + nTurns * TURN_S + END_HOLD_S;

  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const raf = useRef(0);
  const finished = active && t >= total;

  useEffect(() => {
    if (!active || paused || t >= total) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      setT((v) => Math.min(total, v + dt * speed));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [active, paused, speed, total, t >= total]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = useCallback(() => { setT(0); setPaused(false); setActive(true); }, []);
  const stop = useCallback(() => { setActive(false); setPaused(false); setT(0); }, []);

  const { view, caption, phase } = useMemo(() => {
    const tp = nPass * PASS_S;
    const ta = tp + (def.approach ? APPROACH_S : 0);
    // Pasadas: la aguja recorre cada una; las anteriores quedan con su hilo.
    const k = Math.min(nPass, t / PASS_S);
    const shown = Math.min(nPass, Math.floor(k) + (t < tp ? 1 : 0));
    const v: DemoView = {
      passes: passes.slice(0, shown),
      pending: null,
      loops: ref.loops.filter((i) => i < shown),
      approach: def.approach ? (t <= tp ? 0 : approachMax * Math.min(1, (t - tp) / APPROACH_S)) : 0,
      needleT: t < tp ? k : null,
      turns: [],
    };
    if (t >= ta) v.turns = ref.knot.slice(0, Math.min(nTurns, Math.floor((t - ta) / TURN_S) + 1));
    if (t >= total) v.approach = approachMax;
    let cap: string, ph: 'pasadas' | 'acercar' | 'nudo' | 'fin';
    if (nPass > 0 && t < tp) { ph = 'pasadas'; cap = `Pasada ${Math.min(nPass, Math.floor(k) + 1)} de ${nPass}: la aguja entra por un borde, atraviesa el tejido y sale por el otro. El hilo queda dentro de la herida.`; }
    else if (def.approach && t < ta) { ph = 'acercar'; cap = 'Se tira del hilo para acercar los bordes de la herida hasta que se toquen, sin apretar de más.'; }
    else if (t < total - END_HOLD_S) { ph = 'nudo'; const i = Math.min(nTurns - 1, Math.floor((t - ta) / TURN_S)); cap = `Nudo (${knotName}): ${ref.knot.slice(0, i + 1).map(turnLabel).join(' + ')}. ${i + 1} de ${nTurns} vueltas.`; }
    else { ph = 'fin'; cap = '¡Listo! Esa es la técnica completa. Ahora hazlo tú.'; }
    return { view: v, caption: cap, phase: ph };
  }, [t, total, nPass, nTurns, passes, ref, def.approach, approachMax, knotName]);

  return { active, paused, speed, setSpeed, togglePause: () => setPaused((p) => !p), start, stop, finished, view, caption, phase, progress: Math.min(1, t / total), total };
}
void KNOT_LABEL; void KNOT_TURNS;
