import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dist, effectiveParams, evaluateFlapAttempt, getFlapModel, replay, type AttemptEvaluation, type FlapParams, type Mode, type SessionAction, type Vec2 } from '@gpa/shared';
import { api } from '../../lib/api';
import type { AttemptDto } from '../../lib/types';

export interface Anim { k: number; inc: number; kind: 'transfer' | 'incision' | null; running: boolean; paused: boolean; speed: number; /** El colgajo lo mueve el usuario con el ratón: se muestra sin suavizado. */ manual: boolean }
const IDLE: Anim = { k: 0, inc: 0, kind: null, running: false, paused: false, speed: 1, manual: false };

export interface Saved { attempt: AttemptDto; evaluation: AttemptEvaluation }

export function useFlapSimulator(id: string, initialMode: Mode) {
  const model = getFlapModel(id)!;
  const [mode, setMode] = useState<Mode>(initialMode);
  const [params, setParams] = useState<FlapParams>(() => effectiveParams(id, initialMode));
  const [marks, setMarks] = useState<Vec2[]>([]);
  const [actions, setActions] = useState<SessionAction[]>([]);
  const [help, setHelp] = useState(false);
  const [compare, setCompare] = useState(false);
  const [anim, setAnim] = useState<Anim>(IDLE);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<Promise<string> | null>(null);

  const def = useMemo(() => model.caseDef(params), [model, params]);
  const session = useMemo(() => replay(actions), [actions]);
  const complete = marks.length >= def.markCount;
  const design = useMemo(() => (complete ? model.design(marks, params) : null), [model, marks, params, complete]);
  const preview = useMemo(() => evaluateFlapAttempt(id, mode, { marks, params }, actions), [id, mode, marks, params, actions]);
  const refMarks = useMemo(() => model.referenceMarks(params, marks.length ? marks : undefined), [model, params, marks]);
  const refDesign = useMemo(() => model.design(refMarks, params), [model, refMarks, params]);

  const record = useCallback((a: SessionAction) => setActions((x) => [...x, a]), []);

  const reset = useCallback((m: Mode, p?: FlapParams) => {
    setMode(m); setParams(p ?? effectiveParams(id, m)); setMarks([]); setActions([]); setHelp(false); setCompare(false); setAnim(IDLE); setSaved(null); setError(null); attempt.current = null;
  }, [id]);

  const ensureAttempt = useCallback((): Promise<string> => {
    if (!attempt.current) attempt.current = api<{ attempt: { id: string } }>('/api/attempts', { method: 'POST', body: { procedureId: id, mode } }).then((r) => r.attempt.id).catch((e) => { attempt.current = null; throw e; });
    return attempt.current;
  }, [id, mode]);

  // El intento se abre en la primera acción para que la duración parta de ahí.
  useEffect(() => { if (actions.length === 1 && !saved) void ensureAttempt().catch((e: Error) => setError(e.message)); }, [actions.length, saved, ensureAttempt]);

  const revealed = mode === 'guiado' || (mode === 'practica' && help) || saved !== null;
  const showMeasures = mode !== 'evaluacion' || saved !== null;

  const review = () => record({ t: 'revisar' });
  const pick = (p: Vec2) => {
    if (saved) return;
    setAnim(IDLE);
    setMarks((m) => {
      if (m.length < def.markCount) return [...m, p];
      let best = 0, bd = Infinity;
      m.forEach((q, i) => { const d = dist(q, p); if (d < bd) { bd = d; best = i; } });
      return m.map((q, i) => (i === best ? p : q));
    });
    record({ t: 'marcar' });
  };
  const moveMark = (i: number, p: Vec2, final: boolean) => { if (saved) return; setMarks((m) => m.map((q, j) => (j === i ? p : q))); if (final) { record({ t: 'marcar' }); setAnim(IDLE); } };
  const undo = () => { if (saved) return; setMarks((m) => m.slice(0, -1)); record({ t: 'marcar' }); setAnim(IDLE); };
  const clear = () => { if (saved) return; setMarks([]); setAnim(IDLE); };
  const confirm = () => { if (complete) record({ t: 'confirmar' }); };
  const askHelp = () => { if (mode !== 'practica') return; setHelp(true); record({ t: 'ayuda' }); };
  const setAngle = (angle: number) => { if (saved || mode === 'evaluacion') return; setParams({ ...params, angle }); setMarks([]); setActions((a) => a); setAnim(IDLE); };

  const playIncision = () => { if (design) setAnim((a) => ({ ...a, kind: 'incision', inc: 0, running: true, paused: false, manual: false })); };
  const transfer = () => { if (!design) return; record({ t: 'mover' }); setAnim((a) => ({ ...a, kind: 'transfer', k: 0, running: true, paused: false, manual: false })); };
  /** Arrastre del colgajo con el ratón: fija la fracción de la transferencia (0..1); es reversible. */
  const scrubStart = () => { if (!design) return; if (!saved) record({ t: 'mover' }); setAnim((a) => ({ ...a, kind: 'transfer', running: false, paused: false, manual: true })); };
  const scrub = (k: number) => { if (!design) return; setAnim((a) => ({ ...a, kind: 'transfer', k: Math.max(0, Math.min(1, k)), running: false, paused: false, manual: true })); };
  const pause = () => setAnim((a) => ({ ...a, paused: true }));
  const resume = () => setAnim((a) => ({ ...a, paused: false }));
  const resetAnim = () => setAnim((a) => ({ ...a, k: 0, inc: 0, running: false, paused: false, kind: null }));
  const setSpeed = (speed: number) => setAnim((a) => ({ ...a, speed }));

  useEffect(() => {
    if (!anim.running) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; // el sello de rAF puede ser anterior a performance.now(): nunca retroceder
      setAnim((a) => {
        if (!a.running || a.paused) return a;
        if (a.kind === 'incision') { const inc = Math.min(1, a.inc + (dt * a.speed) / 2.4); return { ...a, inc, running: inc < 1 }; }
        const k = Math.min(1, a.k + (dt * a.speed) / 3.2);
        return { ...a, k, running: k < 1 };
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [anim.running]);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const aid = await ensureAttempt();
      const r = await api<{ attempt: AttemptDto; evaluation: AttemptEvaluation }>(`/api/attempts/${aid}/complete`, { method: 'POST', body: { submission: { marks, params }, actions } });
      setSaved(r);
      setAnim((a) => ({ ...a, k: a.k }));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return { model, id, mode, params, def, marks, actions, session, complete, design, preview, refMarks, refDesign, revealed, showMeasures, help, compare, setCompare, anim, saved, busy, error,
    changeMode: (m: Mode) => reset(m), restart: () => reset(mode, params),
    review, pick, moveMark, undo, clear, confirm, askHelp, setAngle, playIncision, transfer, scrubStart, scrub, pause, resume, resetAnim, setSpeed, save };
}
export type FlapSim = ReturnType<typeof useFlapSimulator>;
