import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clamp, evaluateSutureAttempt, GAP0, KNOT_TURNS, referenceSubmission, replay, sutureCaseDef, getSutureSpec, effectiveKnot, type AttemptEvaluation, type KnotKind, type KnotTurn, type Mode, type SessionAction, type SPass, type SutureSubmission, type Vec2 } from '@gpa/shared';
import { api } from '../../lib/api';
import type { AttemptDto } from '../../lib/types';

export interface NeedleAnim { t: number; running: boolean; paused: boolean; speed: number }
const IDLE: NeedleAnim = { t: 0, running: false, paused: false, speed: 1 };

/** Los puntos pertenecen al tejido: al acercar los bordes cada lado se desplaza hacia la línea central. */
export const tissueToView = (p: Vec2, approach: number): Vec2 => ({ x: p.x, y: p.y - Math.sign(p.y || 1) * (approach / 2) });
export const viewToTissue = (p: Vec2, approach: number): Vec2 => ({ x: p.x, y: p.y + Math.sign(p.y || 1) * (approach / 2) });

export function useSutureLab(id: string, initialMode: Mode) {
  const spec = getSutureSpec(id)!;
  const [mode, setMode] = useState<Mode>(initialMode);
  const [knotKind, setKnotKind] = useState<KnotKind>(spec.knotChoice ? 'surgeon' : spec.knot);
  const knot = effectiveKnot(spec, mode, knotKind);
  const def = useMemo(() => sutureCaseDef(id, mode, knotKind)!, [id, mode, knotKind]);
  const [passes, setPasses] = useState<SPass[]>([]);
  const [pending, setPending] = useState<Vec2 | null>(null);
  const [loops, setLoops] = useState<number[]>([]);
  const [approach, setApproach] = useState<number | null>(null);
  const [turns, setTurns] = useState<KnotTurn[]>([]);
  const [angle, setAngle] = useState(90);
  const [depth, setDepth] = useState(3);
  const [actions, setActions] = useState<SessionAction[]>([]);
  const [help, setHelp] = useState(false);
  const [compare, setCompare] = useState(false);
  const [anim, setAnim] = useState<NeedleAnim>(IDLE);
  const [saved, setSaved] = useState<{ attempt: AttemptDto; evaluation: AttemptEvaluation } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<Promise<string> | null>(null);

  const submission: SutureSubmission = useMemo(() => ({ passes, loops, approach, knot: turns, params: spec.knotChoice ? { knot: knotKind } : undefined }), [passes, loops, approach, turns, spec.knotChoice, knotKind]);
  const preview = useMemo(() => evaluateSutureAttempt(id, mode, submission, actions), [id, mode, submission, actions]);
  const session = useMemo(() => replay(actions), [actions]);
  const reference = useMemo(() => referenceSubmission(spec, knot), [spec, knot]);
  const record = useCallback((a: SessionAction) => setActions((x) => [...x, a]), []);

  const reset = useCallback((m: Mode) => {
    setMode(m); setPasses([]); setPending(null); setLoops([]); setApproach(null); setTurns([]); setActions([]); setHelp(false); setCompare(false); setAnim(IDLE); setSaved(null); setError(null); attempt.current = null;
  }, []);

  const ensureAttempt = useCallback((): Promise<string> => {
    if (!attempt.current) attempt.current = api<{ attempt: { id: string } }>('/api/attempts', { method: 'POST', body: { procedureId: id, mode } }).then((r) => r.attempt.id).catch((e) => { attempt.current = null; throw e; });
    return attempt.current;
  }, [id, mode]);
  useEffect(() => { if (actions.length === 1 && !saved) void ensureAttempt().catch((e: Error) => setError(e.message)); }, [actions.length, saved, ensureAttempt]);

  const revealed = mode === 'guiado' || (mode === 'practica' && help) || saved !== null;
  const showMeasures = mode !== 'evaluacion' || saved !== null;
  const total = def.passCount;
  const full = passes.length >= total && total > 0;
  const approachMm = approach ?? 0;

  /** `inTissue`: el clic viene de la escena 3D, que ya da coordenadas del tejido; el plano 2D da coordenadas de pantalla (con los bordes desplazados). */
  const pick = (p: Vec2, inTissue = false) => {
    if (saved || total === 0 || full) return;
    const q = inTissue ? p : viewToTissue(p, approachMm);
    setAnim(IDLE);
    if (!pending) { setPending(q); return; }
    setPasses((x) => [...x, { entry: pending, exit: q, angle, depth }]);
    setPending(null);
    record({ t: 'marcar' });
  };
  const undoPass = () => {
    if (saved) return;
    if (pending) { setPending(null); return; }
    if (!passes.length) return;
    const n = passes.length - 1;
    setPasses((x) => x.slice(0, n)); setLoops((l) => l.filter((i) => i < n)); record({ t: 'marcar' }); setAnim(IDLE);
  };
  const clearAll = () => { if (saved) return; setPasses([]); setPending(null); setLoops([]); setAnim(IDLE); record({ t: 'marcar' }); };
  const toggleLoop = (i: number) => { if (!saved) setLoops((l) => (l.includes(i) ? l.filter((j) => j !== i) : [...l, i].sort((a, b) => a - b))); };
  const review = () => record({ t: 'revisar' });
  const need = KNOT_TURNS[knot];
  const confirm = () => { if (full || (total === 0 && turns.length >= need)) record({ t: 'confirmar' }); };
  const askHelp = () => { if (mode === 'practica') { setHelp(true); record({ t: 'ayuda' }); } };
  const setApproachMm = (v: number) => { if (!saved) setApproach(clamp(Math.round(v * 10) / 10, 0, GAP0 + 2)); };
  const addTurn = (t: KnotTurn) => {
    if (saved || turns.length >= need + 1) return;
    setTurns((x) => [...x, t]);
    if (total === 0) record({ t: 'marcar' }); // en la técnica "nudo" las vueltas son lo único que se marca
  };
  const undoTurn = () => { if (!saved) setTurns((x) => x.slice(0, -1)); };
  const chooseKnot = (k: KnotKind) => { if (saved || mode === 'evaluacion') return; setKnotKind(k); setTurns([]); };
  const play = () => {
    if (total === 0) { if (turns.length >= need) record({ t: 'mover' }); return; } // sin aguja que animar: cerrar el nudo
    if (!passes.length) return;
    record({ t: 'mover' }); setAnim((a) => ({ ...a, t: 0, running: true, paused: false }));
  };
  const pause = () => setAnim((a) => ({ ...a, paused: true }));
  const resume = () => setAnim((a) => ({ ...a, paused: false }));
  const resetAnim = () => setAnim((a) => ({ ...a, t: 0, running: false, paused: false }));
  const setSpeed = (speed: number) => setAnim((a) => ({ ...a, speed }));

  useEffect(() => {
    if (!anim.running) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; // el sello de rAF puede ser anterior a performance.now(): nunca retroceder
      setAnim((a) => (!a.running || a.paused ? a : { ...a, t: Math.min(passes.length, a.t + (dt * a.speed) / 1.6), running: a.t + (dt * a.speed) / 1.6 < passes.length }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [anim.running, passes.length]);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const aid = await ensureAttempt();
      const r = await api<{ attempt: AttemptDto; evaluation: AttemptEvaluation }>(`/api/attempts/${aid}/complete`, { method: 'POST', body: { submission, actions } });
      setSaved(r);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return { spec, id, def, mode, knot, knotKind, passes, pending, loops, approach, approachMm, turns, angle, depth, setAngle, setDepth, actions, session, help, compare, setCompare, anim, saved, busy, error,
    submission, preview, reference, revealed, showMeasures, full, total,
    changeMode: reset, restart: () => reset(mode), pick, undoPass, clearAll, toggleLoop, review, confirm, askHelp, setApproachMm, addTurn, undoTurn, chooseKnot, play, pause, resume, resetAnim, setSpeed, save };
}
export type SutureSim = ReturnType<typeof useSutureLab>;
