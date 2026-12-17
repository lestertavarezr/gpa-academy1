import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyToPoly, buildGuidedScript, closureStitches, donorClosure, effectiveParams, getFlapModel, polyLength, quickCheckFor, stitchTargets,
  type FlapParams, type GuidedStep, type GuidedTool, type Vec2,
} from '@gpa/shared';
import { loadHead, type HeadData } from './head';
import type { GuidedView } from './GuidedScene';

export function useGuided(id: string, need3d = true) {
  const model = getFlapModel(id)!;
  const [params, setParams] = useState<FlapParams>(() => effectiveParams(id, 'guiado'));
  const [head, setHead] = useState<HeadData | null>(null);
  const [headError, setHeadError] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [trace, setTrace] = useState(0);
  const [lift, setLift] = useState(0);
  const [k, setK] = useState(0);
  const [stitches, setStitches] = useState(0);
  const [closure, setClosure] = useState(0);
  const [guides, setGuides] = useState(true);
  const [view, setViewState] = useState<GuidedView>('work');
  const [viewNonce, setViewNonce] = useState(0);
  const [freeLook, setFreeLook] = useState(false);
  const [answer, setAnswer] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  // Demostración automática: el programa hace la técnica entera antes de que la practiques.
  const [demo, setDemo] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [demoDone, setDemoDone] = useState(false);

  const load = useCallback(() => { setHeadError(null); loadHead().then(setHead).catch((e: Error) => setHeadError(e.message)); }, []);
  useEffect(() => { if (need3d) load(); }, [need3d, load]);

  const def = useMemo(() => model.caseDef(params), [model, params]);
  const marks = useMemo(() => model.referenceMarks(params), [model, params]);
  const design = useMemo(() => model.design(marks, params), [model, marks, params]);
  const totalTrace = useMemo(() => (design ? design.incisions.reduce((a, l) => a + polyLength(l), 0) : 0), [design]);
  // Piel que queda abierta donde estaba el colgajo: se cierra y se sutura (no debe quedar piel abierta).
  const donor = useMemo(() => (design ? donorClosure(design) : null), [design]);
  const targets = useMemo(() => {
    if (!design) return [] as { p: Vec2; normal: Vec2 }[];
    const outlines = design.pieces.map((p) => applyToPoly(p.poly, p.transform, 1));
    const flap = stitchTargets(outlines, Math.max(5, def.view.half / 3.6), donor ? 8 : 12);
    const line = donor ? closureStitches(donor, 6) : [];
    // Sin puntos encimados: los del colgajo que caen sobre la línea de cierre se descartan.
    const apart = flap.filter((t) => line.every((c) => Math.hypot(c.p.x - t.p.x, c.p.y - t.p.y) > 4.5));
    return [...line, ...apart].slice(0, 16);
  }, [design, def.view.half, donor]);
  const steps: GuidedStep[] = useMemo(() => (design ? buildGuidedScript(def, design, targets.length, !!donor) : []), [def, design, targets.length, donor]);
  const step = steps[Math.min(idx, steps.length - 1)];
  const quick = useMemo(() => quickCheckFor(id), [id]);

  const tool: GuidedTool = freeLook ? 'explore' : step?.tool ?? 'explore';

  const done = useMemo(() => {
    if (!step) return false;
    switch (step.kind) {
      case 'incision': return trace >= totalTrace - 0.4;
      case 'levantar': return lift >= 0.98;
      case 'transponer': return k >= 0.985;
      case 'cerrar': return closure >= 0.98;
      case 'suturar': return targets.length > 0 && stitches >= targets.length;
      default: return false;
    }
  }, [step, trace, totalTrace, lift, k, closure, stitches, targets.length]);

  const index = (kind: string) => steps.findIndex((s) => s.kind === kind);
  const goTo = useCallback((n: number) => { setIdx(Math.max(0, Math.min(steps.length - 1, n))); setFreeLook(false); }, [steps.length]);
  const next = useCallback(() => { if (step?.kind === 'control') { setFinished(true); return; } goTo(idx + 1); }, [goTo, idx, step]);

  // Los pasos con gesto avanzan solos al completarse (con una pausa breve para ver el resultado).
  const advanced = useRef(-1);
  useEffect(() => {
    if (!done || advanced.current === idx || (demo && paused)) return;
    const t = setTimeout(() => { advanced.current = idx; setTrace((v) => (step?.kind === 'incision' ? totalTrace : v)); if (step?.kind === 'levantar') setLift(1); if (step?.kind === 'transponer') setK(1); if (step?.kind === 'cerrar') setClosure(1); goTo(idx + 1); }, 750);
    return () => clearTimeout(t);
  }, [done, idx, goTo, step, totalTrace, demo, paused]);
  useEffect(() => { if (advanced.current > idx) advanced.current = idx - 1; }, [idx]);

  const resetFrom = useCallback((i: number) => {
    const at = (kind: string) => steps.findIndex((s) => s.kind === kind);
    if (i <= at('incision')) setTrace(0);
    if (i <= at('levantar')) setLift(0);
    if (i <= at('transponer')) setK(0);
    if (i <= at('suturar')) { setStitches(0); setClosure(0); }
    setAnswer(null); setFinished(false); advanced.current = -1;
  }, [steps]);

  const restart = useCallback(() => { setDemo(false); setPaused(false); setDemoDone(false); resetFrom(0); setIdx(0); setFreeLook(false); }, [resetFrom]);
  const undo = useCallback(() => {
    if (step?.kind === 'suturar' && stitches > 0) { setStitches(stitches - 1); return; }
    if (step?.kind === 'incision' && trace > 0) { setTrace(0); return; }
    if (step?.kind === 'levantar' && lift > 0) { setLift(0); return; }
    if (step?.kind === 'transponer' && k > 0) { setK(0); return; }
    if (step?.kind === 'cerrar' && closure > 0) { setClosure(0); return; }
    if (idx > 0) { const j = idx - 1; resetFrom(j); setIdx(j); setFreeLook(false); }
  }, [step, stitches, trace, lift, k, closure, idx, resetFrom]);
  const canUndo = idx > 0 || trace > 0 || lift > 0 || k > 0 || closure > 0 || stitches > 0;

  const setView = (v: GuidedView) => { setViewState(v); setViewNonce((n) => n + 1); };
  const setAngle = (angle: number) => { setParams({ ...params, angle }); restart(); };

  const stitch = (i: number) => { if (i === stitches) setStitches(i + 1); };
  /** Teclado: avanza (+1) o retrocede (−1) el gesto del paso activo. */
  const nudge = (dir: 1 | -1) => {
    if (!step) return;
    if (step.kind === 'incision') setTrace((v) => Math.max(0, Math.min(totalTrace, v + dir * 4)));
    else if (step.kind === 'levantar') setLift((v) => Math.max(0, Math.min(1, v + dir * 0.05)));
    else if (step.kind === 'transponer') setK((v) => Math.max(0, Math.min(1, v + dir * 0.04)));
    else if (step.kind === 'cerrar') setClosure((v) => Math.max(0, Math.min(1, v + dir * 0.05)));
  };
  const placeNext = () => { if (step?.kind === 'suturar' && stitches < targets.length) setStitches(stitches + 1); };

  const startDemo = () => { resetFrom(0); setDemoDone(false); setPaused(false); setDemo(true); setFreeLook(false); setIdx(1); };
  /** Termina la demostración (al verla completa o al omitirla) y empieza la práctica desde el plan. */
  const startPractice = () => { setDemo(false); setPaused(false); setDemoDone(false); resetFrom(0); setIdx(1); setFreeLook(false); };

  // Piloto automático de la demostración: avanza el gesto del paso activo y pasa al siguiente.
  useEffect(() => {
    if (!demo || paused || !step || !design) return;
    if (step.kind === 'caso' || step.kind === 'plan') {
      const t = setTimeout(() => setIdx((i) => Math.min(i + 1, steps.length - 1)), 3600 / speed);
      return () => clearTimeout(t);
    }
    if (step.kind === 'control') { setDemoDone(true); return; }
    if (done) return;
    if (step.kind === 'suturar') {
      const t = setInterval(() => setStitches((n) => Math.min(targets.length, n + 1)), 650 / speed);
      return () => clearInterval(t);
    }
    const secs = step.kind === 'incision' ? 5.5 : step.kind === 'levantar' ? 2.4 : step.kind === 'cerrar' ? 3.2 : 4.6;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      const d = (dt * speed) / secs;
      if (step.kind === 'incision') setTrace((v) => Math.min(totalTrace, v + d * totalTrace));
      else if (step.kind === 'levantar') setLift((v) => Math.min(1, v + d));
      else if (step.kind === 'cerrar') setClosure((v) => Math.min(1, v + d));
      else setK((v) => Math.min(1, v + d));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [demo, paused, step, design, done, speed, steps.length, targets.length, totalTrace]);

  const progress = (() => {
    if (!step) return 0;
    switch (step.kind) {
      case 'incision': return totalTrace ? trace / totalTrace : 0;
      case 'levantar': return lift;
      case 'transponer': return k;
      case 'cerrar': return closure;
      case 'suturar': return targets.length ? stitches / targets.length : 0;
      default: return 0;
    }
  })();

  return {
    model, params, def, marks, design, steps, step, idx, head, headError, retry: load,
    trace, lift, k, closure, donor, stitches, targets, totalTrace, tool, done, progress,
    guides, setGuides, view, setView, viewNonce, freeLook, setFreeLook,
    setTrace, setLift, setK, setClosure, stitch, nudge, placeNext, next, back: () => goTo(idx - 1), goTo, restart, undo, canUndo, setAngle,
    quick, answer, setAnswer, finished, setFinished, indexOf: index,
    demo, paused, setPaused, speed, setSpeed, demoDone, startDemo, startPractice,
  };
}
