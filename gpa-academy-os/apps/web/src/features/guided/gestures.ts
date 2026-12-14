import { advanceTrace, angleDelta, applyTransform, nearestOnPolyline, pointInPolygon, type FlapDesign, type GuidedKind, type GuidedTool, type Vec2 } from '@gpa/shared';

export const TRACE_TOL = 3.6;
export const TRACE_STEP = 7;

/** Lo que los gestos necesitan del estado de la práctica (se lee siempre el valor más reciente). */
export interface GestureProps {
  tool: GuidedTool;
  kind: GuidedKind;
  design: FlapDesign;
  trace: number;
  lift: number;
  k: number;
  onTrace: (mm: number) => void;
  onLift: (v: number) => void;
  onMove: (k: number) => void;
}

export interface GesturePoint<T> { plan: Vec2; extra: T }

/**
 * Gestos de ratón/dedo compartidos por la vista 3D y la vista plana: cortar (seguir la línea), levantar (arrastrar
 * hacia arriba) y mover el colgajo (giro o avance acumulados). `getPoint` convierte el evento en un punto del plano de la figura.
 */
export function attachGestures<T>(
  el: Element,
  getPoint: (ev: PointerEvent) => GesturePoint<T> | null,
  props: { current: GestureProps },
  hover: (p: GesturePoint<T> | null, gripping: boolean) => void,
): () => void {
  let drag: { id: number; lastAng?: number; acc?: number; startY?: number; lift0?: number; startPt?: Vec2; startK?: number } | null = null;
  const piecesAt = (k: number): Vec2[][] => props.current.design.pieces.map((pc) => pc.poly.map((q) => applyTransform(q, pc.transform, k)));
  const onPiece = (pl: Vec2, k: number) => piecesAt(k).some((poly) => pointInPolygon(pl, poly) || nearestOnPolyline([...poly, poly[0]], pl).dist < 2.5);
  const gesturePhase = (P: GestureProps) => P.tool !== 'explore' && (P.kind === 'incision' || P.kind === 'levantar' || P.kind === 'transponer');

  const onDown = (ev: Event) => {
    const e = ev as PointerEvent, P = props.current;
    if (P.tool === 'explore' || e.button !== 0) return;
    const pt = getPoint(e); if (!pt) return;
    const pl = pt.plan;
    if (P.kind === 'incision') {
      const hit = nearestOnPolyline(P.design.incisions.flat(), pl);
      if (hit.dist > TRACE_TOL * 1.8 || hit.s > P.trace + TRACE_STEP) return;
      drag = { id: e.pointerId };
    } else if (P.kind === 'levantar') {
      if (!onPiece(pl, P.k)) return;
      drag = { id: e.pointerId, startY: e.clientY, lift0: P.lift };
    } else if (P.kind === 'transponer') {
      if (!onPiece(pl, P.k)) return;
      const t0 = P.design.pieces[0].transform;
      drag = { id: e.pointerId, startPt: pl, startK: P.k, acc: 0, lastAng: t0.kind === 'rotate' ? Math.atan2(pl.y - t0.pivot.y, pl.x - t0.pivot.x) : 0 };
    } else return;
    try { (el as Element & { setPointerCapture(id: number): void }).setPointerCapture(e.pointerId); } catch { /* sin captura: el gesto sigue mientras el puntero esté sobre el visor */ }
    e.preventDefault();
    hover(pt, true);
  };
  const onMove = (ev: Event) => {
    const e = ev as PointerEvent, P = props.current;
    const pt = getPoint(e);
    hover(gesturePhase(P) ? pt : null, !!drag);
    const d = drag; if (!d || d.id !== e.pointerId || !pt) return;
    const pl = pt.plan;
    if (P.kind === 'incision') {
      const next = advanceTrace(P.design.incisions.flat(), P.trace, pl, TRACE_TOL, TRACE_STEP);
      if (next > P.trace) P.onTrace(next);
    } else if (P.kind === 'levantar') {
      P.onLift(Math.min(1, Math.max(0, (d.lift0 ?? 0) + ((d.startY ?? 0) - e.clientY) / 170)));
    } else if (P.kind === 'transponer') {
      const t = P.design.pieces[0].transform;
      let frac = P.k;
      if (t.kind === 'rotate') {
        const a = Math.atan2(pl.y - t.pivot.y, pl.x - t.pivot.x);
        d.acc = (d.acc ?? 0) + angleDelta(d.lastAng ?? a, a); d.lastAng = a;
        frac = (d.startK ?? 0) + d.acc / t.angle;
      } else {
        const l = Math.hypot(t.vec.x, t.vec.y) || 1;
        frac = (d.startK ?? 0) + ((pl.x - d.startPt!.x) * t.vec.x + (pl.y - d.startPt!.y) * t.vec.y) / (l * l);
      }
      P.onMove(Math.min(1, Math.max(0, frac)));
    }
  };
  const onUp = (ev: Event) => {
    const e = ev as PointerEvent;
    if (drag?.id === e.pointerId) { drag = null; try { (el as Element & { releasePointerCapture(id: number): void }).releasePointerCapture(e.pointerId); } catch { /* ya liberado */ } }
  };
  const onLeave = () => { if (!drag) hover(null, false); };
  el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp); el.addEventListener('pointerleave', onLeave);
  return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); el.removeEventListener('pointerleave', onLeave); };
}
