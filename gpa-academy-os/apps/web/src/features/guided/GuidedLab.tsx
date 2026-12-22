import { useEffect, useRef, useState } from 'react';
import { deg, PHASE_LABEL, TOOL_LABEL, type GuidedPhase, type GuidedTool } from '@gpa/shared';
import { Icon, type IconName } from '../../components/icons';
import { LabFrame, type LabHeader } from '../../components/labframe';
import { Button, Segmented } from '../../components/ui';
import { SceneBoundary, webglAvailable } from '../scene/Stage';
import { GuidedStage } from './GuidedScene';
import { GuidedPlane } from './GuidedPlane';
import { GuidedSoft } from './GuidedSoft';
import { useGuided } from './useGuided';

const PHASES: GuidedPhase[] = ['plan', 'incision', 'transposicion', 'cierre'];
const TOOLS: GuidedTool[] = ['explore', 'scalpel', 'forceps', 'suture'];
const TOOL_ICON: Record<GuidedTool, IconName> = { explore: 'explorar', scalpel: 'bisturi', forceps: 'pinzas', suture: 'sutura' };

/** Botón de la barra de instrumentos: icono y nombre. `locked` explica por qué no está disponible en lugar de quedarse mudo. */
function ToolButton({ icon, label, active, locked, onClick, testid }: { icon: IconName; label: string; active?: boolean; locked?: string | null; onClick: () => void; testid: string }) {
  return (
    <button data-testid={testid} aria-pressed={active} aria-disabled={locked ? true : undefined} title={locked ?? label} aria-label={locked ? `${label}. ${locked}` : label} onClick={onClick}
      className={`relative flex min-h-13 w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium transition-colors ${active ? 'bg-action text-on-action' : locked ? 'cursor-not-allowed text-fg-3' : 'text-fg hover:bg-fg/8'}`}>
      <Icon name={icon} size={22} />{label}
      {locked && <span className="absolute right-1.5 top-1 rounded-full bg-card" aria-hidden><Icon name="candado" size={12} /></span>}
    </button>
  );
}

export function GuidedLab({ id, head, onClassic }: { id: string; head: LabHeader; onClassic: () => void }) {
  const webgl = webglAvailable();
  const [failed, setFailed] = useState<string | null>(null);        // falló la escena WebGL
  const [softFailed, setSoftFailed] = useState<string | null>(null); // falló la vista 3D por software
  const [plano, setPlano] = useState(() => new URLSearchParams(window.location.search).get('plano') === '1');
  // Con WebGL: escena 3D acelerada. Sin WebGL (o si falla): la misma escena dibujada por software. Último recurso: vista plana.
  const useWebgl = webgl && !failed;
  const use3d = !plano && !softFailed;
  const g = useGuided(id, use3d);
  const { step, def, design } = g;
  const wrap = useRef<HTMLDivElement>(null);
  const [pressed, setPressed] = useState(false);
  const [why, setWhy] = useState<string | null>(null); // motivo por el que un instrumento está bloqueado (visible también en táctil)
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => { sheet.current?.scrollTo({ top: 0 }); }, [g.idx, g.demoDone]); // cada paso se lee desde su título
  useEffect(() => { if (!why) return; const t = setTimeout(() => setWhy(null), 3200); return () => clearTimeout(t); }, [why]);
  useEffect(() => { const up = () => setPressed(false); window.addEventListener('pointerup', up); return () => window.removeEventListener('pointerup', up); }, []);

  if (!step || !design) return <p className="p-6 text-sm text-slate-300">Esta técnica no tiene diseño de referencia para la práctica guiada. <button className="underline" onClick={onClassic}>Abrir el laboratorio clásico</button>.</p>;

  const phaseIdx = PHASES.indexOf(step.phase);
  const hasGesture = !!step.progressLabel;
  const t0 = design.pieces[0]?.transform;
  const pct = Math.round(g.progress * 100);
  const progressText = step.kind === 'transponer' && t0
    ? t0.kind === 'rotate' ? `${Math.abs(deg(t0.angle) * g.k).toFixed(0)}° / ${Math.abs(deg(t0.angle)).toFixed(0)}°` : `${(Math.hypot(t0.vec.x, t0.vec.y) * g.k).toFixed(1).replace('.', ',')} mm`
    : step.kind === 'suturar' ? `${g.stitches} / ${g.targets.length}` : `${pct} %`;
  const feedback = g.done ? 'Paso completado.' : step.kind === 'incision' ? 'Mantén pulsado y sigue la línea · cruza los ángulos sin soltar.'
    : step.kind === 'levantar' ? 'Sujeta el colgajo · arrastra hacia arriba.' : step.kind === 'transponer' ? 'Sujeta el colgajo · sigue la guía dorada.' : step.kind === 'cerrar' ? 'Sujeta la piel abierta · arrastra los bordes hacia la línea central.' : step.kind === 'suturar' ? `Haz clic en el punto ${Math.min(g.stitches + 1, g.targets.length)}.` : '';
  const planStage = step.kind === 'plan' ? step.planStage ?? 0 : step.kind === 'caso' ? 0 : null;
  const choices = def.paramChoices?.angle;
  const onPlan = step.kind === 'plan' || step.kind === 'caso';

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); g.nudge(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); g.nudge(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (step.kind === 'suturar') g.placeNext(); else if (step.button && step.kind !== 'control') g.next(); }
  };

  const tool = (t: GuidedTool) => {
    const enabled = !g.demo && (t === 'explore' || step.tool === t);
    const usedIn = g.steps.find((x) => x.tool === t && x.kind !== 'caso' && x.kind !== 'plan');
    const locked = enabled ? null : g.demo ? 'Se libera al terminar u omitir la demostración.' : usedIn ? `Se usa en el paso «${usedIn.title}».` : 'No se usa en esta técnica.';
    return <ToolButton key={t} testid={`herramienta-${t}`} icon={TOOL_ICON[t]} label={TOOL_LABEL[t]} active={g.tool === t} locked={locked}
      onClick={() => { if (locked) { setWhy(`${TOOL_LABEL[t]}: ${locked}`); return; } setWhy(null); g.setFreeLook(t === 'explore' && step.tool !== 'explore' ? !g.freeLook : false); }} />;
  };
  const last = g.steps.length;

  return (
    <LabFrame head={head} testid="guiado" label={`Práctica guiada: ${def.title}`} soft={use3d && !useWebgl ? { detail: failed } : null}>
      <div className="guided">
        {/* Visor */}
        <div
          ref={wrap}
          className="guided-stage lab-stage-bg focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action"
          tabIndex={0} role="application" onKeyDown={onKey} onPointerDown={() => { setPressed(true); wrap.current?.focus({ preventScroll: true }); }}
          aria-label={`Modelo de cabeza para practicar ${def.title}. Mantén pulsado y arrastra para cortar, levantar y mover el colgajo. Teclado: flechas para avanzar o retroceder el gesto, Enter para colocar el siguiente punto.`}
          data-testid="escenario-guiado" data-paso={step.id} data-pulsado={pressed ? '1' : '0'}
        >
          {!use3d ? (
            <GuidedPlane def={def} design={design} marks={g.marks} kind={step.kind} planStage={planStage} tool={g.tool} guides={g.guides} trace={g.trace} lift={g.lift} k={g.k} stitches={g.stitches} targets={g.targets} onTrace={g.setTrace} onLift={g.setLift} onMove={g.setK} onStitch={g.stitch} donor={g.donor} closure={g.closure} onClose={g.setClosure} demo={g.demo} />
          ) : g.head && !useWebgl ? (
            <GuidedSoft head={g.head} def={def} design={design} marks={g.marks} kind={step.kind} planStage={planStage} tool={g.tool} guides={g.guides} trace={g.trace} lift={g.lift} k={g.k} stitches={g.stitches} targets={g.targets} view={g.view} viewNonce={g.viewNonce} onTrace={g.setTrace} onLift={g.setLift} onMove={g.setK} onStitch={g.stitch} donor={g.donor} closure={g.closure} onClose={g.setClosure} demo={g.demo} onFail={setSoftFailed} />
          ) : g.head ? (
            <SceneBoundary onError={(e) => setFailed(e.message || 'Error al dibujar la escena 3D')} fallback={null}>
              <GuidedStage head={g.head} def={def} design={design} marks={g.marks} kind={step.kind} planStage={planStage} tool={g.tool} guides={g.guides} trace={g.trace} lift={g.lift} k={g.k} stitches={g.stitches} targets={g.targets} view={g.view} viewNonce={g.viewNonce} onTrace={g.setTrace} onLift={g.setLift} onMove={g.setK} onStitch={g.stitch} donor={g.donor} closure={g.closure} onClose={g.setClosure} demo={g.demo} />
            </SceneBoundary>
          ) : (
            <div className="absolute inset-0 grid place-items-center text-sm text-fg-2" role="status">
              {g.headError ? <div className="text-center"><p>No se pudo cargar el modelo de cabeza.</p><Button size="sm" variant="ghost" className="mt-2" onClick={g.retry}>Reintentar</Button></div> : 'Cargando el modelo de cabeza…'}
            </div>
          )}
          {/* Controles de vista: una sola fila arriba, fuera de la zona de trabajo */}
          <div className="absolute inset-x-2 top-2 flex flex-wrap items-center justify-end gap-1.5 sm:inset-x-3 sm:top-3 sm:gap-2" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            {use3d && <Segmented size="sm" label="Cámara" className="!bg-card/95 shadow-sm" value={g.view} onChange={g.setView} items={[{ id: 'work', label: 'Trabajo', testid: 'vista-work', title: 'Vista de trabajo' }, { id: 'oblique', label: 'Oblicua', testid: 'vista-oblique' }]} />}
            <Segmented size="sm" label="Tipo de vista" className="!bg-card/95 shadow-sm" value={plano ? 'plano' : '3d'} onChange={(v) => setPlano(v === 'plano')} items={[{ id: '3d', label: '3D', testid: 'vista-3d' }, { id: 'plano', label: '2D', testid: 'vista-plano', title: 'Plano 2D' }]} />
            <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-edge bg-card/95 px-3 text-[13px] font-medium text-fg-2 shadow-sm"><input type="checkbox" className="h-4 w-4" checked={g.guides} onChange={(e) => g.setGuides(e.target.checked)} data-testid="guias" />Guías</label>
          </div>
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-start gap-2" role="status">
            {softFailed && use3d === false && !plano && <p className="lab-pill pointer-events-auto" data-testid="aviso-sin-webgl">No se pudo dibujar la vista 3D: usas la vista plana. <details><summary className="cursor-pointer py-1">Detalle técnico</summary><code className="break-words text-xs">{softFailed}</code></details></p>}
            {why && <p className="lab-pill font-medium" data-testid="motivo-bloqueo">{why}</p>}
            {g.freeLook && use3d && <p className="lab-pill">Explorando: arrastra para girar, rueda para acercar</p>}
          </div>
        </div>

        {/* Instrumentos */}
        <div className="guided-tools" role="toolbar" aria-label="Instrumentos">
          {TOOLS.map(tool)}
          <span className="mx-1 h-8 w-px bg-edge xl:mx-0 xl:my-1 xl:h-px xl:w-10" aria-hidden />
          <button className="flex min-h-13 w-13 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-fg-2 hover:bg-fg/8 disabled:opacity-45 xl:w-16" onClick={g.undo} disabled={!g.canUndo || g.demo} data-testid="guiado-deshacer"><Icon name="deshacer" size={22} />Deshacer</button>
          <button className="flex min-h-13 w-13 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-fg-2 hover:bg-fg/8 xl:w-16" onClick={g.restart} data-testid="guiado-reiniciar"><Icon name="reiniciar" size={22} />Reiniciar</button>
        </div>

        {/* Panel guiado (hoja inferior en móvil y tablet) */}
        <aside ref={sheet} className="guided-side" aria-label="Guía de la práctica">
          <div className="mb-3 flex items-end gap-3">
            <ol className="grid flex-1 grid-cols-[.8fr_1fr_1.55fr_.8fr] gap-2" aria-label="Fases">
              {PHASES.map((ph, i) => (
                <li key={ph} data-fase={ph} aria-current={i === phaseIdx ? 'step' : undefined} className={`text-xs ${i === phaseIdx ? 'font-semibold text-fg' : 'text-fg-3'}`}>
                  <span className="mb-1 flex gap-0.5" aria-hidden>{g.steps.map((x, n) => x.phase === ph ? <span key={x.id} className={`h-1.5 flex-1 rounded-full ${n < g.idx || g.finished ? 'bg-action' : n === g.idx ? 'bg-cyan' : 'bg-fg/15'}`} /> : null)}</span>
                  {PHASE_LABEL[ph]}
                </li>
              ))}
            </ol>
            <span className="font-data text-[13px] text-fg-2" data-testid="contador-paso">{String(g.idx + 1).padStart(2, '0')} / {String(last).padStart(2, '0')}</span>
          </div>

          {g.demo && (
            <div className="mb-4 rounded-xl bg-cyan/12 p-3" data-testid="demo-banner">
              <p className="flex items-center gap-2 text-sm font-semibold"><span className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent" />Demostración automática</p>
              <p className="mt-0.5 text-[13px] text-fg-2">Mira cómo se hace la técnica completa. Después la haces tú.</p>
              {!g.demoDone ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" className="!bg-card" onClick={() => g.setPaused(!g.paused)} data-testid="demo-pausa" aria-pressed={g.paused}>{g.paused ? 'Reanudar' : 'Pausa'}</Button>
                  <Segmented size="sm" label="Velocidad" className="!bg-card" value={String(g.speed)} onChange={(v) => g.setSpeed(+v)} items={[0.5, 1, 2].map((v) => ({ id: String(v), label: `${String(v).replace('.', ',')}×`, testid: `demo-vel-${v}` }))} />
                  <button className="min-h-9 text-[13px] text-accent underline underline-offset-4 pointer-coarse:min-h-11" onClick={g.startPractice} data-testid="demo-omitir">Omitir y practicar</button>
                </div>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button onClick={g.startPractice} data-testid="demo-hazlo">¡Ahora hazlo tú!</Button>
                  <Button variant="ghost" className="!bg-card" onClick={g.startDemo} data-testid="demo-repetir">Ver otra vez</Button>
                </div>
              )}
            </div>
          )}
          <div aria-live="polite">
            <h2 className="font-display text-xl font-semibold leading-tight xl:text-2xl" data-testid="titulo-paso">{step.title}</h2>
            {hasGesture && (
              <div className="mt-3" data-testid="progreso-paso">
                <div className="flex items-center justify-between text-sm"><span className="text-fg-2">{step.progressLabel}</span><output className="font-data text-fg" data-testid="progreso-valor">{progressText}</output></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fg/12" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={step.progressLabel}><span className="block h-full rounded-full bg-action transition-[width] duration-100" style={{ width: `${pct}%` }} /></div>
                <p className="mt-2 text-sm font-medium text-accent" role="status">{feedback}</p>
              </div>
            )}
            <p className="mt-2 text-[15px] leading-relaxed text-fg-2" data-testid="texto-paso">{step.text}</p>
          </div>

          {def.figureFit && <p className="mt-3 rounded-lg border border-gold/40 bg-gold/10 p-3 text-[13px] leading-relaxed text-warn">Figura de referencia: el programa mueve un bloque guardado de forma rígida; no deriva el trazado real de esta técnica.</p>}

          {onPlan && choices && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm"><span className="text-fg-2">Ángulo del caso</span>
              <Segmented size="sm" label="Ángulo del caso" value={String(g.params.angle)} onChange={(a) => g.setAngle(+a)} items={choices.map((a) => ({ id: String(a), label: `${a}°`, testid: `angulo-${a}` }))} />
            </div>
          )}

          {step.kind === 'control' && !g.finished && !g.demo && g.quick && (
            <div className="mt-5 rounded-xl border border-edge p-3" data-testid="pregunta">
              <p className="text-[13px] text-fg-3">Comprobación</p>
              <p className="mt-0.5 text-sm font-medium">{g.quick.question}</p>
              <div className="mt-2 space-y-2">{g.quick.options.map((o, i) => <button key={i} onClick={() => g.setAnswer(i)} aria-pressed={g.answer === i} data-testid={`respuesta-${i}`} className={`min-h-11 w-full rounded-lg border px-3 py-2 text-left text-sm ${g.answer === i ? (o.correct ? 'border-ok bg-ok/10' : 'border-danger bg-danger/8') : 'border-edge hover:bg-fg/5'}`}>{o.text}</button>)}</div>
              {g.answer !== null && <p className="mt-2 text-sm leading-snug text-fg-2" role="status" data-testid="respuesta-texto">{g.quick.options[g.answer].feedback}</p>}
            </div>
          )}

          {g.finished && (
            <div className="mt-5 rounded-xl bg-ok/10 p-3 text-sm leading-relaxed" data-testid="terminado">
              <p className="font-semibold">Recorrido completado</p>
              <p className="mt-1 text-fg-2">Esta práctica guiada no genera puntaje. Para diseñar la técnica tú mismo y recibir una evaluación, abre el laboratorio clásico.</p>
              <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={onClassic} data-testid="ir-clasico">Practicar con puntaje</Button><Button size="sm" variant="ghost" onClick={g.restart}>Repetir</Button></div>
            </div>
          )}

          {step.kind === 'caso' && !g.demo && (
            <div className="mt-4 grid gap-2">
              <Button onClick={g.startDemo} data-testid="ver-demo"><Icon name="reproducir" size={18} />Ver cómo se hace</Button>
              <Button variant="ghost" onClick={g.next} data-testid="paso-siguiente">Practicar directamente</Button>
            </div>
          )}
          {step.kind === 'plan' && !g.demo && (
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
              <Button variant="ghost" onClick={g.back} data-testid="plan-atras">Atrás</Button>
              <Button onClick={g.next} data-testid="plan-siguiente">{step.button}</Button>
            </div>
          )}
          {step.kind === 'control' && step.button && !g.finished && !g.demo && <Button className="mt-4 w-full" onClick={g.next} data-testid="paso-siguiente">{step.button}</Button>}
          {hasGesture && g.done && !g.demo && <Button className="mt-4 w-full" onClick={g.next} data-testid="paso-continuar">Continuar</Button>}

          <div className="mt-5 border-t border-edge pt-4">
            <h3 className="text-sm font-semibold">Por qué importa este paso</h3>
            <p className="mt-1 text-sm leading-relaxed text-fg-2" data-testid="por-que">{step.why}</p>
          </div>

          <details className="mt-4 border-t border-edge text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-medium">Ratón y teclado</summary>
            <p className="leading-relaxed text-fg-2">Mantén pulsado el botón del ratón (o el dedo) sobre la zona marcada y arrastra. Suelta para pausar; arrastra hacia atrás para deshacer un movimiento sin terminar. Los puntos de sutura se colocan uno a uno, en orden.</p>
            <p className="mb-3 mt-2 leading-relaxed text-fg-2">Teclado: enfoca el modelo y usa → o ↑ para avanzar el gesto, ← o ↓ para retroceder, y Enter para colocar el siguiente punto o continuar.</p>
          </details>
          <details className="border-t border-edge text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-medium">Límites y créditos</summary>
            <p className="leading-relaxed text-fg-2">Ejercicio de geometría sobre una superficie, no una evaluación de competencia quirúrgica ni una guía operatoria. Los colgajos, la herida y las incisiones son ilustrativos: no hay tejidos, perfusión ni mecánica reales. Revisión por experto: pendiente.</p>
            <p className="mb-3 mt-2 text-[13px] leading-relaxed text-fg-3">Superficie de la cabeza: Lee Perry-Smith / Infinite-Realities, vía three.js, <a className="underline" href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Textura de color y mapa de normales: InfiniteScan (conversión: Morgan McGuire y Guedis Cardenas; adaptación: Keijiro Takahashi), CC BY 3.0. Geometría y UV sin modificar; no representa a ningún paciente.</p>
          </details>
          <button className="flex min-h-11 w-full items-center border-t border-edge text-left text-sm text-accent underline underline-offset-4" onClick={onClassic} data-testid="abrir-clasico">Diseñarla tú mismo, con puntaje</button>
        </aside>
      </div>
    </LabFrame>
  );
}
export default GuidedLab;
