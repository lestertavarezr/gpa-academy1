import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { deg, PHASE_LABEL, TOOL_LABEL, type GuidedPhase, type GuidedTool } from '@gpa/shared';
import { SceneBoundary, webglAvailable } from '../scene/Stage';
import { GuidedStage } from './GuidedScene';
import { GuidedPlane } from './GuidedPlane';
import { GuidedSoft } from './GuidedSoft';
import { useGuided } from './useGuided';

const PHASES: GuidedPhase[] = ['plan', 'incision', 'transposicion', 'cierre'];
const TOOLS: GuidedTool[] = ['explore', 'scalpel', 'forceps', 'suture'];
const INK = '#1f2428';

const btn = 'rounded-md border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40';

export function GuidedLab({ id, onClassic }: { id: string; onClassic: () => void }) {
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

  return (
    <section className="overflow-hidden rounded-2xl border border-[#d9dddc] bg-[#f6f6f4] shadow-xl" style={{ color: INK }} data-testid="guiado" aria-label="Práctica guiada">
      {/* Barra de instrumentos */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfe2e0] bg-[#f4f4f2] px-4 py-2.5">
        <span className="text-sm text-[#5b666b]">{def.title}</span>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Instrumentos">
          {TOOLS.map((t) => {
            const enabled = !g.demo && (t === 'explore' || step.tool === t);
            const active = g.tool === t;
            return <button key={t} data-testid={`herramienta-${t}`} aria-pressed={active} disabled={!enabled} onClick={() => g.setFreeLook(t === 'explore' && step.tool !== 'explore' ? !g.freeLook : false)} className={`${btn} ${active ? 'border-[#9aa3a7] bg-white font-medium shadow-sm' : 'border-transparent bg-transparent text-[#4a555a] hover:bg-white/70'}`}>{TOOL_LABEL[t]}</button>;
          })}
          <span className="mx-1 h-5 w-px bg-[#d4d8d6]" />
          <button className={`${btn} border-transparent hover:bg-white/70`} onClick={g.undo} disabled={!g.canUndo || g.demo} data-testid="guiado-deshacer">Deshacer</button>
          <button className={`${btn} border-transparent hover:bg-white/70`} onClick={g.restart} data-testid="guiado-reiniciar">Reiniciar</button>
        </div>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_25rem]">
        {/* Visor */}
        <div
          ref={wrap}
          className="relative h-[62vh] min-h-[26rem] bg-[#e9ebe8] outline-none focus-visible:ring-2 focus-visible:ring-[#1f2a33] xl:h-[calc(100vh-15rem)] xl:min-h-[32rem]"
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
            <div className="absolute inset-0 grid place-items-center text-sm text-[#5b666b]" role="status">
              {g.headError ? <div className="text-center"><p>No se pudo cargar el modelo de cabeza.</p><button className={`${btn} mt-2 bg-white`} onClick={g.retry}>Reintentar</button></div> : 'Cargando el modelo de cabeza…'}
            </div>
          )}
          <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
          {use3d && <div className="flex overflow-hidden rounded-md border border-[#c8cdca] bg-[#fafbf9]/90 text-sm backdrop-blur" role="group" aria-label="Cámara">
            {(['work', 'oblique'] as const).map((v) => <button key={v} aria-pressed={g.view === v} data-testid={`vista-${v}`} onClick={() => g.setView(v)} className={`px-3 py-1.5 ${g.view === v ? 'bg-white font-medium' : 'text-[#4a555a] hover:bg-white/70'}`}>{v === 'work' ? 'Vista de trabajo' : 'Oblicua'}</button>)}
          </div>}
          <div className="flex overflow-hidden rounded-md border border-[#c8cdca] bg-[#fafbf9]/90 text-sm backdrop-blur" role="group" aria-label="Tipo de vista">
            {([false, true] as const).map((pl) => <button key={String(pl)} aria-pressed={plano === pl} data-testid={pl ? 'vista-plano' : 'vista-3d'} onClick={() => setPlano(pl)} className={`px-3 py-1.5 ${plano === pl ? 'bg-white font-medium' : 'text-[#4a555a] hover:bg-white/70'}`}>{pl ? 'Plano 2D' : '3D'}</button>)}
          </div>
          </div>
          <label className="absolute bottom-4 right-4 flex cursor-pointer items-center gap-2 rounded-md bg-white/90 px-3 py-2 text-sm shadow-sm"><input type="checkbox" checked={g.guides} onChange={(e) => g.setGuides(e.target.checked)} data-testid="guias" /> Guías</label>
          {step.kind === 'plan' && !g.demo && (
            <div className="absolute bottom-4 left-4 w-48 rounded-md border border-[#c8cdca] bg-white/90 p-2.5 shadow-sm">
              <p className="mb-2 text-xs text-[#505d65]">Plan de referencia · {(step.planStage ?? 0) + 1} / 3</p>
              <div className="flex gap-1.5"><button className={`${btn} flex-1 bg-white py-1 text-xs`} onClick={g.back} data-testid="plan-atras">Atrás</button><button className={`${btn} flex-1 border-[#293d4b] bg-[#293d4b] py-1 text-xs text-white`} onClick={g.next} data-testid="plan-siguiente">Siguiente</button></div>
            </div>
          )}
          {use3d && !useWebgl && <p className="absolute left-4 top-4 max-w-[55%] rounded-md border border-[#cfd8d2] bg-white/90 px-3 py-1.5 text-[11px] leading-snug text-[#46525a]" role="status" data-testid="aviso-3d-software">Vista 3D por software: tu navegador no tiene WebGL, así que se dibuja sin aceleración (puede ir algo más lenta).{failed && <details className="mt-1"><summary className="cursor-pointer">Detalle técnico</summary><code className="break-words">{failed}</code></details>}</p>}
          {(softFailed || (!webgl && plano)) && <p className="absolute left-4 top-4 max-w-[60%] rounded-md border border-[#e0c97a] bg-[#fff8e0] px-3 py-2 text-xs leading-snug text-[#6b5410]" role="status" data-testid="aviso-sin-webgl">{softFailed ? <>No se pudo dibujar la vista 3D: usas la vista plana. <details className="mt-1"><summary className="cursor-pointer">Detalle técnico</summary><code className="break-words">{softFailed}</code></details></> : 'Vista plana: las mismas acciones, sin la cabeza 3D.'}</p>}
          {g.freeLook && use3d && <p className="pointer-events-none absolute left-4 top-4 rounded-md bg-[#1f2a33] px-3 py-1.5 text-xs text-white">Explorando: arrastra para girar · rueda para acercar</p>}
        </div>

        {/* Panel guiado */}
        <aside className="border-l border-[#dfe2e0] bg-[#fbfbfa] p-5 xl:max-h-[calc(100vh-15rem)] xl:overflow-y-auto" aria-label="Guía de la práctica">
          <div className="mb-3 flex items-center justify-between text-sm text-[#5b666b]"><span>Práctica guiada</span><span data-testid="contador-paso">{String(g.idx + 1).padStart(2, '0')} / {String(g.steps.length).padStart(2, '0')}</span></div>
          <ol className="mb-5 grid grid-cols-4 gap-1.5" aria-label="Fases">
            {PHASES.map((ph, i) => <li key={ph} data-fase={ph} aria-current={i === phaseIdx ? 'step' : undefined} className={`border-t-2 pt-1.5 text-xs ${i === phaseIdx ? 'border-[#1f2428] font-medium text-[#1f2428]' : i < phaseIdx ? 'border-[#8a949a] text-[#5b666b]' : 'border-[#d4d8d6] text-[#8a949a]'}`}>{PHASE_LABEL[ph]}</li>)}
          </ol>

          {g.demo && (
            <div className="mb-4 rounded-md border border-[#cdd6dc] bg-[#eef3f6] p-3" data-testid="demo-banner">
              <p className="flex items-center gap-2 text-sm font-semibold"><span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#2a7f62]" />Demostración automática</p>
              <p className="mt-0.5 text-[13px] text-[#46525a]">Mira cómo se hace la técnica completa. Después la haces tú.</p>
              {!g.demoDone ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <button className={`${btn} bg-white py-1 text-xs`} onClick={() => g.setPaused(!g.paused)} data-testid="demo-pausa" aria-pressed={g.paused}>{g.paused ? 'Reanudar' : 'Pausa'}</button>
                  {[0.5, 1, 2].map((v) => <button key={v} className={`${btn} py-1 text-xs ${g.speed === v ? 'border-[#1f2428] bg-[#1f2428] text-white' : 'bg-white'}`} onClick={() => g.setSpeed(v)} data-testid={`demo-vel-${v}`} aria-pressed={g.speed === v}>{String(v).replace('.', ',')}×</button>)}
                  <button className={`${btn} ml-auto border-transparent py-1 text-xs underline`} onClick={g.startPractice} data-testid="demo-omitir">Omitir y practicar</button>
                </div>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button className={`${btn} border-[#293d4b] bg-[#293d4b] py-2 text-white`} onClick={g.startPractice} data-testid="demo-hazlo">¡Ahora hazlo tú!</button>
                  <button className={`${btn} bg-white py-2`} onClick={g.startDemo} data-testid="demo-repetir">Ver otra vez</button>
                </div>
              )}
            </div>
          )}
          <div aria-live="polite">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6a757a]">{step.eyebrow}</p>
            <h2 className="mt-1 text-[1.65rem] font-semibold leading-tight" data-testid="titulo-paso">{step.title}</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#46525a]" data-testid="texto-paso">{step.text}</p>
          </div>

          {def.figureFit && <p className="mt-3 rounded-md border border-[#e0c97a] bg-[#fff8e0] p-2.5 text-xs leading-relaxed text-[#6b5410]">Figura de referencia: el programa mueve un bloque guardado de forma rígida; no deriva el trazado real de esta técnica.</p>}

          {onPlan && choices && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm"><span className="text-[#5b666b]">Ángulo del caso:</span>
              {choices.map((a) => <button key={a} onClick={() => g.setAngle(a)} aria-pressed={g.params.angle === a} data-testid={`angulo-${a}`} className={`${btn} py-1 font-data text-xs ${g.params.angle === a ? 'border-[#1f2428] bg-[#1f2428] text-white' : 'border-[#c8cdca] bg-white hover:bg-[#f1f2f1]'}`}>{a}°</button>)}
            </div>
          )}

          {hasGesture && (
            <div className="mt-5" data-testid="progreso-paso">
              <div className="flex items-center justify-between text-sm"><span>{step.progressLabel}</span><output className="font-data text-[#46525a]" data-testid="progreso-valor">{progressText}</output></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-[#e1e4e2]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={step.progressLabel}><span className="block h-full bg-[#2a3640] transition-[width] duration-100" style={{ width: `${pct}%` }} /></div>
              <p className="mt-3 text-sm text-[#6a757a]" role="status">{feedback}</p>
            </div>
          )}

          {step.kind === 'control' && !g.finished && !g.demo && (
            <div className="mt-5 space-y-3">
              {g.quick && (
                <div className="rounded-md border border-[#d9dddc] bg-white p-3" data-testid="pregunta">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6a757a]">Comprobación</p>
                  <p className="mt-1 text-sm font-medium">{g.quick.question}</p>
                  <div className="mt-2 space-y-1.5">{g.quick.options.map((o, i) => <button key={i} onClick={() => g.setAnswer(i)} aria-pressed={g.answer === i} data-testid={`respuesta-${i}`} className={`${btn} w-full whitespace-normal text-left text-[13px] ${g.answer === i ? (o.correct ? 'border-[#3d7a5a] bg-[#eef7f1]' : 'border-[#a8505a] bg-[#fbeff0]') : 'border-[#d9dddc] bg-white hover:bg-[#f6f6f4]'}`}>{o.text}</button>)}</div>
                  {g.answer !== null && <p className="mt-2 text-[13px] leading-snug text-[#46525a]" role="status" data-testid="respuesta-texto">{g.quick.options[g.answer].feedback}</p>}
                </div>
              )}
            </div>
          )}

          {g.finished && (
            <div className="mt-5 rounded-md border border-[#cfd8d2] bg-[#f1f7f3] p-3 text-sm leading-relaxed" data-testid="terminado">
              <p className="font-medium">Recorrido completado.</p>
              <p className="mt-1 text-[#46525a]">Esta práctica guiada no genera puntaje. Para diseñar la técnica tú mismo y recibir una evaluación, abre el laboratorio clásico.</p>
              <div className="mt-3 flex flex-wrap gap-2"><button className={`${btn} border-[#293d4b] bg-[#293d4b] text-white`} onClick={onClassic} data-testid="ir-clasico">Practicar en el laboratorio clásico</button><button className={`${btn} bg-white`} onClick={g.restart}>Repetir</button></div>
            </div>
          )}

          {step.kind === 'caso' && !g.demo && (
            <div className="mt-5">
              <p className="mb-2 text-[13px] text-[#525b5e]">Antes de practicar, mira cómo se hace: el programa la realiza completa, paso a paso.</p>
              <button className="w-full rounded-md bg-[#252b30] px-4 py-3 text-sm font-medium text-white hover:bg-[#1b2024]" onClick={g.startDemo} data-testid="ver-demo">▶ Ver cómo se hace</button>
            </div>
          )}
          {step.button && !g.finished && !g.demo && step.kind !== 'incision' && (
            <button className={`mt-3 w-full rounded-md px-4 py-3 text-sm font-medium ${step.kind === 'caso' ? 'border border-[#c8cdca] bg-white text-[#252b30] hover:bg-[#f1f2f1]' : 'bg-[#252b30] text-white hover:bg-[#1b2024]'}`} onClick={g.next} data-testid="paso-siguiente">{step.kind === 'caso' ? 'Practicar directamente' : step.button}</button>
          )}
          {hasGesture && g.done && !g.demo && <button className="mt-4 w-full rounded-md bg-[#252b30] px-4 py-3 text-sm font-medium text-white" onClick={g.next} data-testid="paso-continuar">Continuar</button>}

          <div className="mt-6 border-t border-[#dfe2e0] pt-4">
            <h3 className="text-xs font-semibold text-[#3a454b]">Por qué importa este paso</h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#525b5e]" data-testid="por-que">{step.why}</p>
            <Link className="mt-2 inline-block text-[11px] text-[#65727b] underline underline-offset-4" to={`/app/tecnicas/${id}`}>Ver la ficha de la técnica ↗</Link>
          </div>

          <details className="mt-4 border-t border-[#dfe2e0] pt-3 text-sm"><summary className="cursor-pointer font-medium">Ratón y teclado</summary>
            <p className="mt-2 text-[13px] leading-relaxed text-[#525b5e]">Mantén pulsado el botón del ratón (o el dedo) sobre la zona marcada y arrastra. Suelta para pausar; arrastra hacia atrás para deshacer un movimiento sin terminar. Los puntos de sutura se colocan uno a uno, en orden.</p>
            <p className="mt-2 text-[13px] leading-relaxed text-[#525b5e]">Teclado: enfoca el modelo y usa → o ↑ para avanzar el gesto, ← o ↓ para retroceder, y Enter para colocar el siguiente punto o continuar.</p>
          </details>
          <details className="mt-3 border-t border-[#dfe2e0] pt-3 text-sm"><summary className="cursor-pointer font-medium">Límites y créditos</summary>
            <p className="mt-2 text-[13px] leading-relaxed text-[#525b5e]">Ejercicio de geometría sobre una superficie, no una evaluación de competencia quirúrgica ni una guía operatoria. Los colgajos, la herida y las incisiones son ilustrativos: no hay tejidos, perfusión ni mecánica reales. Revisión por experto: pendiente.</p>
            <p className="mt-2 text-[12px] leading-relaxed text-[#6a757a]">Superficie de la cabeza: Lee Perry-Smith / Infinite-Realities, vía three.js, <a className="underline" href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Textura de color y mapa de normales: InfiniteScan (conversión: Morgan McGuire y Guedis Cardenas; adaptación: Keijiro Takahashi), CC BY 3.0. Geometría y UV sin modificar; no representa a ningún paciente.</p>
          </details>
          <button className="mt-4 text-xs text-[#65727b] underline underline-offset-4" onClick={onClassic} data-testid="abrir-clasico">Abrir el laboratorio clásico (diseñas tú, con puntaje)</button>
        </aside>
      </div>
    </section>
  );
}
export default GuidedLab;
