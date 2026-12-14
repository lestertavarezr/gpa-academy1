import { polyLength, polyUpTo, advanceTrace, angleDelta, applyTransform, nearestOnPolyline, pointInPolygon, type FlapDesign, type GuidedKind, type GuidedTool, type Vec2 } from '@gpa/shared';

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
  /** Durante la demostración automática los gestos del usuario se ignoran. */
  demo?: boolean;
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
  const gesturePhase = (P: GestureProps) => !P.demo && P.tool !== 'explore' && (P.kind === 'incision' || P.kind === 'levantar' || P.kind === 'transponer');

  const onDown = (ev: Event) => {
    const e = ev as PointerEvent, P = props.current;
    if (P.demo || P.tool === 'explore' || e.button !== 0) return;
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

/**
 * Dónde está el instrumento durante la demostración automática (punto del plano de la figura y si «sujeta»).
 * Incisión: la punta del corte; levantar: el centro del colgajo; mover: el centro del colgajo ya desplazado;
 * sutura: el siguiente punto (o el último colocado).
 */
export function demoInstrument(
  design: FlapDesign, kind: GuidedKind, trace: number, k: number, stitches: number, targets: { p: Vec2 }[],
): { at: Vec2; grip: boolean; tool: GuidedTool } | null {
  const pc = design.pieces[0];
  const centroid = (poly: Vec2[]) => poly.reduce((a, c) => ({ x: a.x + c.x / poly.length, y: a.y + c.y / poly.length }), { x: 0, y: 0 });
  if (kind === 'incision') {
    let rest = trace;
    for (const l of design.incisions) { const L = polyLength(l); if (rest <= L) { const u = polyUpTo(l, rest); return { at: u[u.length - 1], grip: true, tool: 'scalpel' }; } rest -= L; }
    const last = design.incisions[design.incisions.length - 1]; return { at: last[last.length - 1], grip: true, tool: 'scalpel' };
  }
  if (!pc) return null;
  if (kind === 'levantar') return { at: centroid(pc.poly), grip: true, tool: 'forceps' };
  if (kind === 'transponer') return { at: applyTransform(centroid(pc.poly), pc.transform, k), grip: true, tool: 'forceps' };
  if (kind === 'suturar' && targets.length) return { at: targets[Math.min(stitches, targets.length - 1)].p, grip: false, tool: 'suture' };
  return null;
}
