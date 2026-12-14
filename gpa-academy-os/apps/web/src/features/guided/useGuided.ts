import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyToPoly, buildGuidedScript, effectiveParams, getFlapModel, polyLength, quickCheckFor, stitchTargets,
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
  const [guides, setGuides] = useState(true);
  const [view, setViewState] = useState<GuidedView>('work');
  const [viewNonce, setViewNonce] = useState(0);
  const [freeLook, setFreeLook] = useState(false);
  const [answer, setAnswer] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const load = useCallback(() => { setHeadError(null); loadHead().then(setHead).catch((e: Error) => setHeadError(e.message)); }, []);
  useEffect(() => { if (need3d) load(); }, [need3d, load]);

  const def = useMemo(() => model.caseDef(params), [model, params]);
  const marks = useMemo(() => model.referenceMarks(params), [model, params]);
  const design = useMemo(() => model.design(marks, params), [model, marks, params]);
  const totalTrace = useMemo(() => (design ? design.incisions.reduce((a, l) => a + polyLength(l), 0) : 0), [design]);
  const targets = useMemo(() => {
    if (!design) return [] as { p: Vec2; normal: Vec2 }[];
    const outlines = design.pieces.map((p) => applyToPoly(p.poly, p.transform, 1));
    return stitchTargets(outlines, Math.max(5, def.view.half / 3.6), 12);
  }, [design, def.view.half]);
  const steps: GuidedStep[] = useMemo(() => (design ? buildGuidedScript(def, design, targets.length) : []), [def, design, targets.length]);
  const step = steps[Math.min(idx, steps.length - 1)];
  const quick = useMemo(() => quickCheckFor(id), [id]);

  const tool: GuidedTool = freeLook ? 'explore' : step?.tool ?? 'explore';

  const done = useMemo(() => {
    if (!step) return false;
    switch (step.kind) {
      case 'incision': return trace >= totalTrace - 0.4;
      case 'levantar': return lift >= 0.98;
      case 'transponer': return k >= 0.985;
      case 'suturar': return targets.length > 0 && stitches >= targets.length;
      default: return false;
    }
  }, [step, trace, totalTrace, lift, k, stitches, targets.length]);

  const index = (kind: string) => steps.findIndex((s) => s.kind === kind);
  const goTo = useCallback((n: number) => { setIdx(Math.max(0, Math.min(steps.length - 1, n))); setFreeLook(false); }, [steps.length]);
  const next = useCallback(() => { if (step?.kind === 'control') { setFinished(true); return; } goTo(idx + 1); }, [goTo, idx, step]);

  // Los pasos con gesto avanzan solos al completarse (con una pausa breve para ver el resultado).
  const advanced = useRef(-1);
  useEffect(() => {
    if (!done || advanced.current === idx) return;
    const t = setTimeout(() => { advanced.current = idx; setTrace((v) => (step?.kind === 'incision' ? totalTrace : v)); if (step?.kind === 'levantar') setLift(1); if (step?.kind === 'transponer') setK(1); goTo(idx + 1); }, 750);
    return () => clearTimeout(t);
  }, [done, idx, goTo, step, totalTrace]);
  useEffect(() => { if (advanced.current > idx) advanced.current = idx - 1; }, [idx]);

  const resetFrom = useCallback((i: number) => {
    const at = (kind: string) => steps.findIndex((s) => s.kind === kind);
    if (i <= at('incision')) setTrace(0);
    if (i <= at('levantar')) setLift(0);
    if (i <= at('transponer')) setK(0);
    if (i <= at('suturar')) setStitches(0);
    setAnswer(null); setFinished(false); advanced.current = -1;
  }, [steps]);

  const restart = useCallback(() => { resetFrom(0); setIdx(0); setFreeLook(false); }, [resetFrom]);
  const undo = useCallback(() => {
    if (step?.kind === 'suturar' && stitches > 0) { setStitches(stitches - 1); return; }
    if (step?.kind === 'incision' && trace > 0) { setTrace(0); return; }
    if (step?.kind === 'levantar' && lift > 0) { setLift(0); return; }
    if (step?.kind === 'transponer' && k > 0) { setK(0); return; }
    if (idx > 0) { const j = idx - 1; resetFrom(j); setIdx(j); setFreeLook(false); }
  }, [step, stitches, trace, lift, k, idx, resetFrom]);
  const canUndo = idx > 0 || trace > 0 || lift > 0 || k > 0 || stitches > 0;

  const setView = (v: GuidedView) => { setViewState(v); setViewNonce((n) => n + 1); };
  const setAngle = (angle: number) => { setParams({ ...params, angle }); restart(); };

  const stitch = (i: number) => { if (i === stitches) setStitches(i + 1); };
  /** Teclado: avanza (+1) o retrocede (−1) el gesto del paso activo. */
  const nudge = (dir: 1 | -1) => {
    if (!step) return;
    if (step.kind === 'incision') setTrace((v) => Math.max(0, Math.min(totalTrace, v + dir * 4)));
    else if (step.kind === 'levantar') setLift((v) => Math.max(0, Math.min(1, v + dir * 0.05)));
    else if (step.kind === 'transponer') setK((v) => Math.max(0, Math.min(1, v + dir * 0.04)));
  };
  const placeNext = () => { if (step?.kind === 'suturar' && stitches < targets.length) setStitches(stitches + 1); };

  const progress = (() => {
    if (!step) return 0;
    switch (step.kind) {
      case 'incision': return totalTrace ? trace / totalTrace : 0;
      case 'levantar': return lift;
      case 'transponer': return k;
      case 'suturar': return targets.length ? stitches / targets.length : 0;
      default: return 0;
    }
  })();

  return {
    model, params, def, marks, design, steps, step, idx, head, headError, retry: load,
    trace, lift, k, stitches, targets, totalTrace, tool, done, progress,
    guides, setGuides, view, setView, viewNonce, freeLook, setFreeLook,
    setTrace, setLift, setK, stitch, nudge, placeNext, next, back: () => goTo(idx - 1), goTo, restart, undo, canUndo, setAngle,
    quick, answer, setAnswer, finished, setFinished, indexOf: index,
  };
}
