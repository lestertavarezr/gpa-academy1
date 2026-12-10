import { useRef } from 'react';
import { EDGE, GAP0, WOUND_HALF, needlePath, type SPass, type SutureCaseDef, type Vec2 } from '@gpa/shared';
import { tissueToView, viewToTissue } from './useSutureLab';

export interface SPlanProps {
  def: SutureCaseDef;
  passes: SPass[];
  pending: Vec2 | null;
  loops: number[];
  approach: number;
  reference: SPass[] | null;
  showCompare: boolean;
  needleT: number | null;
  locked: boolean;
  onPick: (p: Vec2) => void;
}

const V = (p: Vec2, a: number) => tissueToView(p, a);

export function SuturePlan({ def, passes, pending, loops, approach, reference, showCompare, needleT, locked, onPick }: SPlanProps) {
  const ref = useRef<SVGSVGElement>(null);
  const { cx, cy, half } = def.view;
  const circle = def.layout === 'circle';
  const toPlan = (e: { clientX: number; clientY: number }): Vec2 => {
    const m = ref.current!.getScreenCTM()!.inverse();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: pt.x, y: -pt.y };
  };
  const fs = half / 22;
  const e = EDGE - approach / 2;
  const needle = (() => {
    if (needleT === null || !passes.length) return null;
    const i = Math.min(passes.length - 1, Math.floor(needleT));
    const f = needleT >= passes.length ? 1 : needleT - i;
    const path = needlePath(passes[i]);
    const q = path[Math.min(path.length - 1, Math.round(f * (path.length - 1)))];
    const p = V({ x: q.x, y: q.y }, approach);
    return { p, z: q.z };
  })();
  const line = (a: Vec2, b: Vec2, color: string, w: number, dash?: string, key?: string | number) => <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" />;

  return (
    <svg ref={ref} data-testid="plano" viewBox={`${cx - half} ${-(cy + half)} ${half * 2} ${half * 2}`} role="img" aria-label={`Plano de la sutura: ${def.title}`}
      className="h-full w-full touch-none select-none rounded-2xl" style={{ background: 'radial-gradient(circle at 40% 35%, #e7b99d, #c98f72)' }}
      onClick={(ev) => { if (!locked) onPick(toPlan(ev)); }}>
      <g transform="scale(1,-1)">
        {!circle && (<>
          <rect x={-WOUND_HALF - 6} y={Math.max(e, 0)} width={(WOUND_HALF + 6) * 2} height={half} fill="rgba(255,255,255,.07)" />
          <rect x={-WOUND_HALF - 6} y={-half} width={(WOUND_HALF + 6) * 2} height={half - Math.max(e, 0)} fill="rgba(0,0,0,.05)" />
          {e > 0 && <rect x={-WOUND_HALF} y={-e} width={WOUND_HALF * 2} height={e * 2} fill="rgba(80,10,20,.75)" />}
          <line x1={-WOUND_HALF} x2={WOUND_HALF} y1={e} y2={e} stroke="#5a1a1a" strokeWidth={0.5} />
          <line x1={-WOUND_HALF} x2={WOUND_HALF} y1={-e} y2={-e} stroke="#5a1a1a" strokeWidth={0.5} />
          <line x1={-WOUND_HALF} x2={-WOUND_HALF} y1={-e} y2={e} stroke="#5a1a1a" strokeWidth={0.5} />
          <line x1={WOUND_HALF} x2={WOUND_HALF} y1={-e} y2={e} stroke="#5a1a1a" strokeWidth={0.5} />
        </>)}
        {circle && <circle r={def.wound.half > 0 ? 8 : 8} fill="none" stroke="#5a1a1a" strokeWidth={0.4} strokeDasharray="1.2 0.9" />}
        {showCompare && reference && reference.map((p, i) => <g key={`r${i}`} data-testid="comparar-ref">{line(p.entry, p.exit, '#C9A227', 0.55, '1.8 1')}<circle cx={p.entry.x} cy={p.entry.y} r={0.7} fill="#C9A227" /><circle cx={p.exit.x} cy={p.exit.y} r={0.7} fill="none" stroke="#C9A227" strokeWidth={0.3} /></g>)}
        {passes.map((p, i) => {
          const a = V(p.entry, approach), b = V(p.exit, approach);
          return (
            <g key={i} data-testid={`pasada-${i}`}>
              {line(a, b, '#0B1E3D', 0.6, undefined, 'l')}
              <circle cx={a.x} cy={a.y} r={0.9} fill="#0B1E3D" stroke="#fff" strokeWidth={0.25} />
              <circle cx={b.x} cy={b.y} r={0.9} fill="#00C2D1" stroke="#0B1E3D" strokeWidth={0.3} />
              {loops.includes(i) && <circle cx={b.x} cy={b.y} r={1.9} fill="none" stroke="#C9A227" strokeWidth={0.4} />}
              <g transform={`translate(${a.x + 1.3} ${a.y + 1.3}) scale(1,-1)`} pointerEvents="none"><text fontSize={fs * 1.15} fontWeight={700} fill="#0B1E3D" stroke="rgba(255,255,255,.85)" strokeWidth={fs * 0.3} paintOrder="stroke" fontFamily="IBM Plex Sans, sans-serif">{i + 1}</text></g>
            </g>
          );
        })}
        {pending && (() => { const a = V(pending, approach); return <circle cx={a.x} cy={a.y} r={1.1} fill="#fff" stroke="#0B1E3D" strokeWidth={0.4} data-testid="entrada-pendiente" />; })()}
        {needle && <g><circle cx={needle.p.x} cy={needle.p.y} r={1.3} fill="#e6c56a" stroke="#0B1E3D" strokeWidth={0.3} data-testid="aguja" /></g>}
        {!circle && (
          <g transform={`translate(${cx + half - 12.5} ${cy + half - 3.2})`}>
            <line x2={10} stroke="#0B1E3D" strokeWidth={0.4} /><line y1={-0.7} y2={0.7} stroke="#0B1E3D" strokeWidth={0.4} /><line x1={10} x2={10} y1={-0.7} y2={0.7} stroke="#0B1E3D" strokeWidth={0.4} />
            <g transform="translate(0 1.9) scale(1,-1)"><text fontSize={fs * 1.05} fill="#0B1E3D" fontFamily="IBM Plex Mono, monospace">10 mm</text></g>
          </g>
        )}
      </g>
    </svg>
  );
}
void GAP0; void viewToTissue;
