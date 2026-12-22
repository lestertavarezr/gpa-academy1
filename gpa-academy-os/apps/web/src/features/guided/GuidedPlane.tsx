import { useEffect, useMemo, useRef, useState } from 'react';
import { applyTransform, bedPolys, closingHull, deg, dist, polyLength, polyUpTo, type Vec2 } from '@gpa/shared';
import type { GuidedSceneProps } from './GuidedScene';
import { attachGestures, demoInstrument } from './gestures';

type PlaneProps = Omit<GuidedSceneProps, 'head' | 'view' | 'viewNonce'>;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pts = (p: Vec2[]) => p.map((q) => `${q.x},${q.y}`).join(' ');
const closed = (p: Vec2[]) => [...p, p[0]];
const GOLD = '#c9a227';

/**
 * Vista plana (SVG) de la práctica guiada: las mismas fases y gestos que la vista 3D, sin WebGL.
 * El plano de la figura está en mm; el grupo interior invierte Y para que +Y quede hacia arriba.
 */
export function GuidedPlane(p: PlaneProps) {
  const { def, design, kind, tool } = p;
  const svgRef = useRef<SVGSVGElement>(null);
  const props = useRef(p); props.current = p;
  const [cursor, setCursor] = useState<{ at: Vec2; grip: boolean } | null>(null);
  const { cx, cy, half } = def.view;
  const R = half * 1.12;
  const fs = half * 0.062;

  // Acceso para pruebas y vídeo (igual que en la vista 3D): plano de la figura (mm) → píxeles de pantalla.
  useEffect(() => {
    const el = svgRef.current as (SVGSVGElement & { __guiado?: unknown }) | null; if (!el) return;
    el.__guiado = {
      proyectar: (pt: Vec2): [number, number] => { const m = el.getScreenCTM(); const q = new DOMPoint(pt.x, -pt.y).matrixTransform(m ?? undefined); return [q.x, q.y]; },
      trazo: design.incisions.flat(),
      piezas: design.pieces.map((pc) => ({ poly: pc.poly, transform: pc.transform })),
      cierre: props.current.donor ?? null,
    };
    return () => { delete el.__guiado; };
  }, [design]);

  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    return attachGestures<null>(
      el,
      (ev) => { const m = el.getScreenCTM(); if (!m) return null; const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()); return { plan: { x: q.x, y: -q.y }, extra: null }; },
      props,
      (pt, grip) => setCursor(pt ? { at: pt.plan, grip } : null),
    );
  }, []);

  const di = p.demo ? demoInstrument(design, kind, p.trace, p.k, p.stitches, p.targets, p.donor?.center) : null;
  const inst = p.demo ? (di && di.tool !== 'suture' ? { at: di.at, grip: di.grip } : null) : cursor;
  const showFinalSet = kind === 'suturar';
  const closeT = p.donor ? (showFinalSet ? 1 : p.k >= 0.999 ? (p.closure ?? 0) : 0) : 0;
  const k = showFinalSet ? 1 : p.k;
  const lift = showFinalSet ? 0 : p.lift;
  const up = lift * (1 - smooth(0.85, 1, k));
  const pieces = design.pieces;
  const t0 = pieces[0]?.transform;
  const showPlan = p.planStage !== null;
  const stage = p.planStage ?? 2;
  const outlinesVisible = p.guides && (showPlan ? stage >= 2 : kind === 'incision' || (kind === 'levantar' && lift < 0.02));
  const showIncisionDone = kind !== 'caso' && kind !== 'plan' && kind !== 'incision';
  const totalLen = useMemo(() => design.incisions.reduce((a, l) => a + polyLength(l), 0), [design]);
  const traced = useMemo(() => {
    const out: Vec2[][] = []; let rest = p.trace;
    for (const l of design.incisions) { const L = polyLength(l); if (rest <= 0) break; out.push(rest >= L ? l : polyUpTo(l, rest)); rest -= L; }
    return out;
  }, [design, p.trace]);
  const centroid = useMemo(() => { const q = pieces[0]?.poly ?? []; return q.reduce((a, c) => ({ x: a.x + c.x / q.length, y: a.y + c.y / q.length }), { x: 0, y: 0 }); }, [pieces]);
  const fullPath = design.incisions.flat();
  const tip = useMemo(() => {
    let rest = p.trace;
    for (const l of design.incisions) { const L = polyLength(l); if (rest <= L) { const u = polyUpTo(l, rest); return u[u.length - 1]; } rest -= L; }
    const last = design.incisions[design.incisions.length - 1]; return last[last.length - 1];
  }, [design, p.trace]);
  const arc = useMemo(() => {
    if (!t0 || t0.kind !== 'rotate' || !pieces[0]) return null;
    let far = pieces[0].poly[0], r = 0;
    for (const q of pieces[0].poly) { const d = dist(q, t0.pivot); if (d > r) { r = d; far = q; } }
    const a0 = Math.atan2(far.y - t0.pivot.y, far.x - t0.pivot.x);
    const at = (f: number) => Array.from({ length: 41 }, (_, i) => ({ x: t0.pivot.x + Math.cos(a0 + t0.angle * f * (i / 40)) * r, y: t0.pivot.y + Math.sin(a0 + t0.angle * f * (i / 40)) * r }));
    return { full: at(1), part: at(Math.max(p.k, 0.001)) };
  }, [t0, pieces, p.k]);

  const Label = ({ at, children, tone = 'dark' }: { at: Vec2; children: React.ReactNode; tone?: 'dark' | 'gold' | 'light' }) => (
    <g transform={`translate(${at.x} ${at.y}) scale(1 -1)`} pointerEvents="none">
      <text textAnchor="middle" fontSize={fs} fontFamily="Inter, system-ui, sans-serif" fontWeight={600} fill={tone === 'gold' ? '#7a5d0a' : '#0b1e3d'} stroke="#fff" strokeWidth={fs * 0.28} paintOrder="stroke" strokeLinejoin="round">{children}</text>
    </g>
  );
  const move = (t: NonNullable<typeof t0>) => (t.kind === 'rotate' ? `rotate(${deg(t.angle * k)} ${t.pivot.x} ${t.pivot.y})` : `translate(${t.vec.x * k} ${t.vec.y * k})`);
  const stroke = (w: number) => ({ strokeWidth: w, vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const });

  return (
    <svg
      ref={svgRef}
      data-testid="visor-plano-guiado"
      viewBox={`${cx - R} ${-(cy + R)} ${2 * R} ${2 * R}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full"
      style={{ touchAction: tool === 'explore' ? 'auto' : 'none', cursor: tool === 'explore' ? 'default' : 'crosshair', background: '#e4eaf2' }}
      role="img"
      aria-label="Vista plana de la piel con el colgajo"
    >
      <defs>
        <radialGradient id="piel-plana" gradientUnits="userSpaceOnUse" cx={cx} cy={-cy} r={R * 1.6}><stop offset="0%" stopColor="#efcfbd" /><stop offset="100%" stopColor="#d9a994" /></radialGradient>
      </defs>
      <rect x={cx - 5 * R} y={-(cy + 5 * R)} width={10 * R} height={10 * R} fill="url(#piel-plana)" />
      <g transform="scale(1 -1)">
        {/* Defecto */}
        {def.defect.length > 2 && <polygon points={pts(def.defect)} fill="#74121f" />}
        {def.fixed.filter((s) => s.kind === 'circle').map((s) => <circle key={s.id} cx={s.pts[0].x} cy={s.pts[0].y} r={s.r ?? 1} fill="#74121f" />)}
        {/* Lecho donante */}
        {(k > 0 || lift > 0.001) && closeT <= 0 && bedPolys(design, k).map((poly, i) => <polygon key={`b${i}`} points={pts(poly)} fill="#74121f" />)}
        {closeT > 0 && closeT < 0.999 && p.donor && <polygon points={pts(closingHull(p.donor, closeT))} fill="#74121f" />}
        {closeT >= 0.999 && p.donor && <g pointerEvents="none"><line x1={p.donor.a.x} y1={p.donor.a.y} x2={p.donor.b.x} y2={p.donor.b.y} stroke="#fff" strokeOpacity={0.62} {...stroke(6.4)} /><line x1={p.donor.a.x} y1={p.donor.a.y} x2={p.donor.b.x} y2={p.donor.b.y} stroke="#6d0a18" {...stroke(3.2)} /></g>}
        {/* Referencias fijas */}
        {(p.guides || showPlan) && def.fixed.map((s) => {
          if (s.kind === 'line') return design.skin && k > 0.001 ? null : <polyline key={s.id} points={pts(s.pts)} fill="none" stroke="#51606b" strokeDasharray="6 5" {...stroke(1.4)} />;
          if (s.kind === 'point' && s.role === 'pivot') return <circle key={s.id} cx={s.pts[0].x} cy={s.pts[0].y} r={half * 0.022} fill={GOLD} stroke="#fff" strokeWidth={half * 0.006} />;
          if (s.kind === 'poly') return <polygon key={s.id} points={pts(s.pts)} fill="none" stroke="#d94a5e" strokeDasharray="6 5" {...stroke(1.6)} />;
          return null;
        })}
        {/* Plan: contornos, incisión prevista, marcas */}
        {outlinesVisible && pieces.map((pc) => <polygon key={`g${pc.id}`} points={pts(pc.poly)} fill={pc.tint ?? '#27b0c4'} fillOpacity={pc.tint ? 0.32 : 0.24} stroke={pc.tint ?? '#007c89'} strokeDasharray="5 4" {...stroke(pc.tint ? 1.8 : 1.4)} />)}
        {/* Ángulos de los miembros de la Z */}
        {(showPlan && stage === 1) && p.guides && design.arcs?.map((a, i) => (
          <g key={`arc${i}`} pointerEvents="none"><polyline points={pts(a.pts)} fill="none" stroke="#00a3b1" {...stroke(2.4)} /><Label at={a.at}>{a.label}</Label></g>
        ))}
        {showPlan && stage >= 1 && p.marks.map((m, i) => (
          <g key={i}><circle cx={m.x} cy={m.y} r={half * 0.03} fill="#0b1e3d" stroke="#fff" strokeWidth={half * 0.008} />{stage === 1 && def.markLabels[i] && <Label at={{ x: m.x, y: m.y + half * 0.09 }}>{def.markLabels[i]}</Label>}</g>
        ))}
        {/* Colgajos (con su desplazamiento, elevación y sombra) */}
        {!(showPlan && stage < 2) && pieces.map((pc) => {
          const c = pc.poly.reduce((a, q) => ({ x: a.x + q.x / pc.poly.length, y: a.y + q.y / pc.poly.length }), { x: 0, y: 0 });
          const sc = 1 + 0.09 * up;
          return (
            <g key={pc.id} transform={move(pc.transform)} style={{ filter: up > 0.02 ? `drop-shadow(0 ${(up * 7).toFixed(1)}px ${(up * 9).toFixed(1)}px rgba(60,20,20,.55))` : undefined }} pointerEvents="none">
              <g transform={`translate(${c.x} ${c.y}) scale(${sc}) translate(${-c.x} ${-c.y})`}>
                <polygon points={pts(pc.poly)} fill="#f0c6b3" stroke="#7a2630" strokeOpacity={0.9} {...stroke(1.6)} />
                {p.guides && kind !== 'suturar' && pc.tag && <g transform={`translate(${c.x} ${c.y}) scale(1 -1)`}><circle r={half * 0.045} fill="#071426" stroke={pc.tint ?? '#fff'} strokeWidth={half * 0.008} /><text textAnchor="middle" dominantBaseline="central" fontSize={half * 0.058} fontWeight={700} fill={pc.tint ?? '#fff'} fontFamily="Inter, system-ui, sans-serif">{pc.tag}</text></g>}
              </g>
            </g>
          );
        })}
        {/* Realce de color de los colgajos (A y B) sobre la piel, y guía de la incisión */}
        {outlinesVisible && pieces.filter((pc) => pc.tint).map((pc) => <polygon key={`t${pc.id}`} points={pts(pc.poly)} fill={pc.tint} fillOpacity={0.32} stroke={pc.tint} strokeDasharray="5 4" pointerEvents="none" {...stroke(1.8)} />)}
        {p.guides && (showPlan && stage >= (design.arcs ? 1 : 2) || kind === 'incision') && !(design.skin && k > 0.001) && design.incisions.map((l, i) => <g key={`gi${i}`} pointerEvents="none"><polyline points={pts(l)} fill="none" stroke="#fff" strokeOpacity={0.65} {...stroke(4.6)} /><polyline points={pts(l)} fill="none" stroke="#0b1e3d" strokeDasharray="7 5" {...stroke(2)} /></g>)}
        {/* Incisión trazada */}
        {!(design.skin && k > 0.001) && (showIncisionDone ? design.incisions : traced).map((l, i) => (
          <g key={`inc${i}`} pointerEvents="none"><polyline points={pts(l)} fill="none" stroke="#fff" strokeOpacity={0.62} {...stroke(6.4)} /><polyline points={pts(l)} fill="none" stroke="#6d0a18" {...stroke(3.2)} /></g>
        ))}
        {kind === 'incision' && fullPath[0] && p.trace < 0.5 && p.guides && <Label at={{ x: fullPath[0].x, y: fullPath[0].y + half * 0.1 }}>Empieza aquí</Label>}
        {kind === 'incision' && p.trace < totalLen && <circle cx={tip.x} cy={tip.y} r={half * 0.02} fill="#fff" stroke="#0b1e3d" strokeWidth={half * 0.006} pointerEvents="none" />}
        {/* Guía del movimiento */}
        {(kind === 'levantar' || kind === 'transponer') && t0 && (arc ? (
          <g pointerEvents="none">
            <polyline points={pts(arc.full)} fill="none" stroke={GOLD} strokeDasharray="6 5" strokeOpacity={0.85} {...stroke(1.6)} />
            {p.k > 0.01 && <polyline points={pts(arc.part)} fill="none" stroke={GOLD} {...stroke(3.4)} />}
            {t0.kind === 'rotate' && <circle cx={t0.pivot.x} cy={t0.pivot.y} r={half * 0.03} fill="none" stroke={GOLD} strokeWidth={half * 0.007} />}
            {p.k > 0.01 && t0.kind === 'rotate' && <Label tone="gold" at={{ x: applyTransform(centroid, t0, p.k).x, y: applyTransform(centroid, t0, p.k).y }}>{Math.abs(deg(t0.angle * p.k)).toFixed(0)}°</Label>}
          </g>
        ) : t0.kind === 'translate' ? (
          <g pointerEvents="none">
            <line x1={centroid.x} y1={centroid.y} x2={centroid.x + t0.vec.x} y2={centroid.y + t0.vec.y} stroke={GOLD} strokeDasharray="6 5" {...stroke(1.8)} />
            {p.k > 0.01 && <line x1={centroid.x} y1={centroid.y} x2={centroid.x + t0.vec.x * p.k} y2={centroid.y + t0.vec.y * p.k} stroke={GOLD} {...stroke(3.4)} />}
            {p.k > 0.01 && <Label tone="gold" at={{ x: centroid.x + (t0.vec.x * p.k) / 2, y: centroid.y + (t0.vec.y * p.k) / 2 + half * 0.07 }}>{(Math.hypot(t0.vec.x, t0.vec.y) * p.k).toFixed(1).replace('.', ',')} mm</Label>}
          </g>
        ) : null)}
        {kind === 'levantar' && p.guides && lift < 0.02 && <Label at={{ x: centroid.x, y: centroid.y - half * 0.12 }}>Sujeta y arrastra hacia arriba</Label>}
        {kind === 'transponer' && p.guides && p.k < 0.02 && <Label at={{ x: centroid.x, y: centroid.y - half * 0.12 }}>Sujeta y {t0?.kind === 'rotate' ? 'gira' : 'desliza'}</Label>}
        {/* Sutura */}
        {(kind === 'suturar' || (kind === 'control' && p.k >= 0.999)) && p.targets.map((tg, i) => {
          const done = i < p.stitches, isNext = i === p.stitches;
          const a = { x: tg.p.x - tg.normal.x * 1.7, y: tg.p.y - tg.normal.y * 1.7 }, b = { x: tg.p.x + tg.normal.x * 1.7, y: tg.p.y + tg.normal.y * 1.7 };
          if (done) return <g key={i} pointerEvents="none"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#14181c" {...stroke(2.6)} /><circle cx={tg.p.x} cy={tg.p.y} r={half * 0.011} fill="#0e1114" /></g>;
          if (kind !== 'suturar') return null;
          const r = half * 0.045;
          return (
            <g key={i} transform={`translate(${tg.p.x} ${tg.p.y})`} role="button" tabIndex={isNext ? 0 : -1} aria-disabled={!isNext} aria-label={`Punto ${i + 1}`} data-testid={`punto-${i + 1}`}
              style={{ cursor: isNext ? 'pointer' : 'default' }} onClick={() => isNext && p.onStitch(i)} onKeyDown={(e) => { if (isNext && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.onStitch(i); } }}>
              <circle r={r} fill={isNext ? '#fff' : 'rgba(255,255,255,.7)'} stroke={isNext ? '#0b1e3d' : '#aab3b8'} strokeWidth={half * 0.007} />
              <g transform="scale(1 -1)"><text textAnchor="middle" dominantBaseline="central" fontSize={r * 1.05} fontWeight={600} fill={isNext ? '#0b1e3d' : '#8a949a'} fontFamily="Inter, system-ui, sans-serif">{i + 1}</text></g>
            </g>
          );
        })}
        {/* Instrumento */}
        {inst && tool !== 'explore' && tool !== 'suture' && (
          <g transform={`translate(${inst.at.x} ${inst.at.y})`} pointerEvents="none">
            {tool === 'scalpel'
              ? <><line x1={0} y1={0} x2={half * 0.11} y2={half * 0.16} stroke="#3a4650" {...stroke(5)} /><circle r={half * 0.012} fill="#fff" stroke="#0b1e3d" strokeWidth={half * 0.005} /></>
              : <><line x1={0} y1={0} x2={half * (inst.grip ? 0.02 : 0.05)} y2={half * 0.16} stroke="#7d8a92" {...stroke(3)} /><line x1={0} y1={0} x2={-half * (inst.grip ? 0.02 : 0.05)} y2={half * 0.16} stroke="#7d8a92" {...stroke(3)} /></>}
          </g>
        )}
      </g>
    </svg>
  );
}
