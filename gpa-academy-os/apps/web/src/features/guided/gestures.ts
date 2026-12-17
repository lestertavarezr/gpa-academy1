import { closingHull, type DonorClosure, polyLength, polyUpTo, advanceTrace, applyTransform, nearestOnPolyline, pointInPolygon, transferDrag, type FlapDesign, type GuidedKind, type GuidedTool, type Vec2 } from '@gpa/shared';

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
  donor?: DonorClosure | null;
  closure?: number;
  onClose?: (v: number) => void;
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
  opts: { capture?: boolean; onGrab?: (on: boolean) => void } = {},
): () => void {
  let drag: { id: number; fn?: (pt: Vec2) => number; startY?: number; lift0?: number; close?: boolean } | null = null;
  const piecesAt = (k: number): Vec2[][] => props.current.design.pieces.map((pc) => pc.poly.map((q) => applyTransform(q, pc.transform, k)));
  /** Índice del colgajo bajo el puntero (null si no hay ninguno). */
  const pieceAt = (pl: Vec2, k: number): number | null => { const i = piecesAt(k).findIndex((poly) => pointInPolygon(pl, poly) || nearestOnPolyline([...poly, poly[0]], pl).dist < 2.5); return i < 0 ? null : i; };
  const onPiece = (pl: Vec2, k: number) => pieceAt(pl, k) !== null;
  const gesturePhase = (P: GestureProps) => !P.demo && P.tool !== 'explore' && (P.kind === 'incision' || P.kind === 'levantar' || P.kind === 'transponer' || P.kind === 'cerrar' || P.kind === 'control');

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
    } else if (P.kind === 'cerrar' && P.donor) {
      const D = P.donor, hull = closingHull(D, P.closure ?? 0);
      if (!(pointInPolygon(pl, hull) || nearestOnPolyline([...hull, hull[0]], pl).dist < 3)) return;
      const dv = (q: Vec2) => Math.abs((q.x - D.center.x) * D.minor.x + (q.y - D.center.y) * D.minor.y);
      const sd = dv(pl), c0 = P.closure ?? 0;
      drag = { id: e.pointerId, close: true, fn: (q) => Math.max(0, Math.min(1, c0 + (sd - dv(q)) / D.half)) };
    } else if (P.kind === 'transponer' || P.kind === 'control') {
      const hit = pieceAt(pl, P.k); if (hit === null) return;
      drag = { id: e.pointerId, fn: transferDrag(P.design.pieces[hit].transform, P.k, pl) };
    } else return;
    opts.onGrab?.(true);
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
    } else if (P.kind === 'cerrar' && d.close && d.fn) {
      P.onClose?.(d.fn(pl));
    } else if ((P.kind === 'transponer' || P.kind === 'control') && d.fn) {
      P.onMove(d.fn(pl));
    }
  };
  const onUp = (ev: Event) => {
    const e = ev as PointerEvent;
    if (drag?.id === e.pointerId) { drag = null; opts.onGrab?.(false); try { (el as Element & { releasePointerCapture(id: number): void }).releasePointerCapture(e.pointerId); } catch { /* ya liberado */ } }
  };
  const onLeave = () => { if (!drag) hover(null, false); };
  el.addEventListener('pointerdown', onDown, { capture: !!opts.capture }); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp); el.addEventListener('pointerleave', onLeave);
  return () => { el.removeEventListener('pointerdown', onDown, { capture: !!opts.capture }); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); el.removeEventListener('pointerleave', onLeave); };
}

/**
 * Dónde está el instrumento durante la demostración automática (punto del plano de la figura y si «sujeta»).
 * Incisión: la punta del corte; levantar: el centro del colgajo; mover: el centro del colgajo ya desplazado;
 * sutura: el siguiente punto (o el último colocado).
 */
export function demoInstrument(
  design: FlapDesign, kind: GuidedKind, trace: number, k: number, stitches: number, targets: { p: Vec2 }[], donorCenter?: Vec2 | null,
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
  if (kind === 'cerrar') return { at: donorCenter ?? centroid(pc.poly), grip: true, tool: 'forceps' };
  if (kind === 'suturar' && targets.length) return { at: targets[Math.min(stitches, targets.length - 1)].p, grip: false, tool: 'suture' };
  return null;
}
