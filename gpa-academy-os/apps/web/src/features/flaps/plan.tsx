import { useRef, useState } from 'react';
import { applyToPoly, bedPolys, closingHull, donorClosure, transferDrag, type FixedShape, type FlapDesign, type FlapCaseDef, type Vec2 } from '@gpa/shared';

const path = (pts: Vec2[], close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + (close ? ' Z' : '');

export interface PlanProps {
  def: FlapCaseDef;
  marks: Vec2[];
  design: FlapDesign | null;
  refDesign: FlapDesign | null;
  refMarks: Vec2[];
  showRef: boolean;
  showCompare: boolean;
  anim: { k: number; inc: number; kind: 'transfer' | 'incision' | null };
  locked: boolean;
  onPick: (p: Vec2) => void;
  onMove: (i: number, p: Vec2, final: boolean) => void;
  /** Arrastrar un colgajo con el ratón para transferirlo (y deshacerlo). */
  onScrubStart?: () => void;
  onScrub?: (k: number) => void;
}

function Shape({ s }: { s: FixedShape }) {
  if (s.kind === 'poly') return <path d={path(s.pts)} fill={s.role === 'defect' ? 'rgba(120,20,30,.55)' : 'rgba(255,255,255,.06)'} stroke={s.role === 'defect' ? '#ff8a8a' : '#9fb4d0'} strokeWidth={0.35} strokeDasharray={s.role === 'defect' ? '1.2 0.8' : undefined} />;
  if (s.kind === 'circle') return <circle cx={s.pts[0].x} cy={s.pts[0].y} r={s.r} fill={s.role === 'defect' ? 'rgba(120,20,30,.55)' : 'none'} stroke={s.role === 'defect' ? '#ff8a8a' : '#9fb4d0'} strokeWidth={0.35} strokeDasharray={s.role === 'defect' ? '1.2 0.8' : '1 1'} />;
  if (s.kind === 'line') return <path d={path(s.pts, false)} fill="none" stroke="#9fb4d0" strokeWidth={0.3} strokeDasharray="1.5 1" />;
  return <circle cx={s.pts[0].x} cy={s.pts[0].y} r={0.7} fill={s.role === 'pivot' ? '#C9A227' : '#9fb4d0'} />;
}

export function FlapPlan({ def, marks, design, refDesign, refMarks, showRef, showCompare, anim, locked, onPick, onMove, onScrubStart, onScrub }: PlanProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const pieceDrag = useRef<((p: Vec2) => number) | null>(null);
  const justDragged = useRef(false);
  const { cx, cy, half } = def.view;
  const toPlan = (e: { clientX: number; clientY: number }): Vec2 => {
    const svg = ref.current!;
    const m = svg.getScreenCTM()!.inverse();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: pt.x, y: -pt.y };
  };
  const labelAt = (i: number) => def.markLabels[Math.min(i, def.markLabels.length - 1)];
  const grid: number[] = [];
  for (let g = Math.ceil((cx - half) / 5) * 5; g <= cx + half; g += 5) grid.push(g);
  const gridY: number[] = [];
  for (let g = Math.ceil((cy - half) / 5) * 5; g <= cy + half; g += 5) gridY.push(g);
  const k = anim.kind === 'transfer' ? anim.k : design && anim.kind === null && anim.k > 0 ? anim.k : 0;
  const incFrac = anim.kind === 'incision' ? anim.inc : anim.kind === 'transfer' ? 1 : 0;
  const fs = half / 22;
  const donor = design ? donorClosure(design) : null;
  const closeT = donor ? Math.min(1, Math.max(0, (k - 0.9) / 0.1)) : 0;

  return (
    <svg ref={ref} data-testid="plano" viewBox={`${cx - half} ${-(cy + half)} ${half * 2} ${half * 2}`} role="img" aria-label={`Plano del caso: ${def.title}`}
      className="h-full w-full touch-none select-none rounded-2xl bg-[#d8a78c]/90"
      style={{ background: 'radial-gradient(circle at 40% 35%, #e7b99d, #c98f72)' }}
      onPointerMove={(e) => { if (pieceDrag.current) { onScrub?.(pieceDrag.current(toPlan(e))); return; } if (drag !== null && !locked) onMove(drag, toPlan(e), false); }}
      onPointerUp={(e) => { if (pieceDrag.current) { pieceDrag.current = null; justDragged.current = true; setTimeout(() => { justDragged.current = false; }, 60); return; } if (drag !== null) { if (!locked) onMove(drag, toPlan(e), true); setDrag(null); } }}
      onPointerLeave={() => { if (drag !== null) setDrag(null); }}
      onClick={(e) => { if (!locked && drag === null && !justDragged.current && (e.target as Element).getAttribute('data-hit') !== 'mark' && (e.target as Element).getAttribute('data-hit') !== 'flap') onPick(toPlan(e)); }}>
      <g transform="scale(1,-1)">
        {grid.map((x) => <line key={`x${x}`} x1={x} x2={x} y1={cy - half} y2={cy + half} stroke="rgba(7,20,38,.12)" strokeWidth={x % 10 === 0 ? 0.18 : 0.08} />)}
        {gridY.map((y) => <line key={`y${y}`} y1={y} y2={y} x1={cx - half} x2={cx + half} stroke="rgba(7,20,38,.12)" strokeWidth={y % 10 === 0 ? 0.18 : 0.08} />)}
        {def.fixed.filter((s) => !(design?.skin && k > 0 && s.kind === 'line')).map((s) => <Shape key={s.id} s={s} />)}
        {showRef && showCompare && refDesign && (<g data-testid="comparar-ref" opacity={0.95}>
          {refDesign.incisions.map((l, i) => <path key={`ri${i}`} d={path(l, false)} fill="none" stroke="#C9A227" strokeWidth={0.5} strokeDasharray="2 1.2" />)}
          {refDesign.pieces.map((p) => <path key={p.id} d={path(applyToPoly(p.poly, p.transform, 1))} fill="rgba(201,162,39,.25)" stroke="#C9A227" strokeWidth={0.4} strokeDasharray="2 1.2" />)}
        </g>)}
        {showRef && !showCompare && refMarks.map((m, i) => <circle key={`rm${i}`} cx={m.x} cy={m.y} r={1.1} fill="none" stroke="#C9A227" strokeWidth={0.35} strokeDasharray="0.8 0.6" data-testid="marca-ref" />)}
        {design && (<g>
          {!(design.skin && k > 0) && design.pieces.map((p) => <path key={`o${p.id}`} d={path(p.poly)} fill={p.tint ? `${p.tint}55` : 'rgba(0,194,209,.10)'} stroke={p.tint ?? '#007f89'} strokeWidth={p.tint ? 0.4 : 0.3} strokeDasharray="1 0.8" />)}
          {!(design.skin && k > 0) && design.incisions.map((l, i) => {
            const n = l.length; const upto = Math.max(1, Math.round((n - 1) * incFrac) + 1);
            const pts = incFrac >= 1 ? l : l.slice(0, upto);
            return <path key={`i${i}`} d={path(pts, false)} fill="none" stroke="#0B1E3D" strokeWidth={0.55} strokeLinecap="round" strokeLinejoin="round" />;
          })}
          {donor && k > 0 && closeT < 0.999 && <path d={path(closingHull(donor, closeT))} fill="rgba(116,18,31,.8)" pointerEvents="none" data-testid="defecto-donante" />}
          {donor && closeT >= 0.999 && (
            <g pointerEvents="none" data-testid="cierre-donante">
              <line x1={donor.a.x} y1={donor.a.y} x2={donor.b.x} y2={donor.b.y} stroke="#4d0b15" strokeWidth={0.55} strokeLinecap="round" />
              {Array.from({ length: Math.max(2, Math.round(Math.hypot(donor.b.x - donor.a.x, donor.b.y - donor.a.y) / 4)) }, (_, i) => {
                const nn = Math.max(2, Math.round(Math.hypot(donor.b.x - donor.a.x, donor.b.y - donor.a.y) / 4));
                const t = (i + 0.5) / nn, x = donor.a.x + (donor.b.x - donor.a.x) * t, y = donor.a.y + (donor.b.y - donor.a.y) * t;
                return <line key={`pt${i}`} x1={x - donor.minor.x * 1.4} y1={y - donor.minor.y * 1.4} x2={x + donor.minor.x * 1.4} y2={y + donor.minor.y * 1.4} stroke="#14181c" strokeWidth={0.35} strokeLinecap="round" />;
              })}
            </g>
          )}
          {design.skin && k > 0 && bedPolys(design, k).map((poly, i) => <path key={`bed${i}`} d={path(poly)} fill="rgba(116,18,31,.85)" pointerEvents="none" data-testid="lecho-z" />)}
          {k <= 0 && design.arcs?.map((a, i) => (
            <g key={`arc${i}`} pointerEvents="none"><path d={path(a.pts, false)} fill="none" stroke="#007f89" strokeWidth={0.45} /><g transform={`translate(${a.at.x} ${a.at.y}) scale(1,-1)`}><text textAnchor="middle" fontSize={fs * 1.2} fontWeight={700} fill="#0B1E3D" stroke="rgba(255,255,255,.85)" strokeWidth={fs * 0.3} paintOrder="stroke" fontFamily="IBM Plex Sans, sans-serif">{a.label}</text></g></g>
          ))}
          {k > 0 && design.pieces.map((p) => <path key={`m${p.id}`} d={path(applyToPoly(p.poly, p.transform, k))} fill="rgba(0,194,209,.38)" stroke="#00606a" strokeWidth={0.45} pointerEvents="none" />)}
          {design.pieces.map((p) => { if (!p.tag) return null; const c = p.poly.reduce((a, q) => ({ x: a.x + q.x / p.poly.length, y: a.y + q.y / p.poly.length }), { x: 0, y: 0 }); const m = applyToPoly([c], p.transform, k)[0]; return <g key={`t${p.id}`} transform={`translate(${m.x} ${m.y}) scale(1,-1)`} pointerEvents="none"><circle r={1.9} fill="#071426" stroke={p.tint ?? '#fff'} strokeWidth={0.35} /><text textAnchor="middle" dominantBaseline="central" fontSize={fs * 1.3} fontWeight={700} fill={p.tint ?? '#fff'} fontFamily="IBM Plex Sans, sans-serif">{p.tag}</text></g>; })}
          {onScrub && design.pieces.map((p) => (
            <path key={`h${p.id}`} d={path(applyToPoly(p.poly, p.transform, k))} fill="transparent" data-hit="flap" data-testid={`colgajo-${p.id}`} style={{ cursor: 'grab' }}
              onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture?.(e.pointerId); onScrubStart?.(); pieceDrag.current = transferDrag(p.transform, k, toPlan(e)); }} />
          ))}
        </g>)}
        {marks.map((m, i) => (
          <g key={`mk${i}`} data-testid={`marca-${i}`}>
            <circle cx={m.x} cy={m.y} r={Math.max(1.6, half / 14)} fill="transparent" data-hit="mark" style={{ cursor: locked ? 'default' : 'grab' }}
              onPointerDown={(e) => { if (locked) return; e.stopPropagation(); (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(i); }} />
            <circle cx={m.x} cy={m.y} r={0.95} fill="#0B1E3D" stroke="#fff" strokeWidth={0.3} pointerEvents="none" />
            <g transform={`translate(${m.x + 1.4} ${m.y + 1.4}) scale(1,-1)`} pointerEvents="none"><text fontSize={fs * 1.15} fontWeight={600} fill="#0B1E3D" stroke="rgba(255,255,255,.8)" strokeWidth={fs * 0.28} paintOrder="stroke" fontFamily="IBM Plex Sans, sans-serif">{labelAt(i)}</text></g>
          </g>
        ))}
        <g transform={`translate(${cx + half - 12.5} ${cy + half - 3.2})`}>
          <line x2={10} stroke="#0B1E3D" strokeWidth={0.4} /><line y1={-0.7} y2={0.7} stroke="#0B1E3D" strokeWidth={0.4} /><line x1={10} x2={10} y1={-0.7} y2={0.7} stroke="#0B1E3D" strokeWidth={0.4} />
          <g transform={`translate(0 1.9) scale(1,-1)`}><text fontSize={fs * 1.05} fill="#0B1E3D" fontFamily="IBM Plex Mono, monospace">10 mm</text></g>
        </g>
      </g>
    </svg>
  );
}
