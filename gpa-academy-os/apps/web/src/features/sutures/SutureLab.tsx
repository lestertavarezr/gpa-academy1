import { useState } from 'react';
import { GAP0, KNOT_LABEL, KNOT_TURNS, MODE_LABEL, referenceSubmission, type Mode } from '@gpa/shared';
import { DEMO } from '../../lib/api';
import { PathNext } from '../../pages/PathPage';
import { Badge, Button, Notice, Panel } from '../../components/ui';
import { ActionBar, MeasuresStrip, ModeBar, PlayBar, QualitySelect, ResultCard, SIM_DISCLAIMER, StepList, ViewToggle, type QualityChoice } from '../../components/lab';
import { SceneBoundary, Stage, webglAvailable } from '../scene/Stage';
import { useSutureLab } from './useSutureLab';
import { useSutureDemo } from './useSutureDemo';
import { SuturePlan } from './plan';
import { SutureScene } from './scene';
import { SutureSoft } from './SutureSoft';

export function SutureLab({ id, title, initialMode, initialView = '3d' }: { id: string; title: string; initialMode: Mode; initialView?: '3d' | 'plano' }) {
  const sim = useSutureLab(id, initialMode);
  const webgl = webglAvailable();
  const [view, setView] = useState<'3d' | 'plano'>(initialView);
  const [stageFailed, setStageFailed] = useState(false);   // falló la escena WebGL
  const [softFailed, setSoftFailed] = useState<string | null>(null); // falló la vista 3D por software
  const [quality, setQuality] = useState<QualityChoice>('auto');
  const { def, mode, saved } = sim;
  const demo = useSutureDemo(def, KNOT_LABEL[sim.knot]);
  const useWebgl = webgl && !stageFailed;
  const activeView = view === '3d' && !softFailed ? '3d' : 'plano';
  const locked = !!saved || demo.active;
  const showHint = mode === 'guiado' || (mode === 'practica' && sim.help);
  const circle = def.layout === 'circle';
  const tendon = def.tissue === 'tendon';
  const reference = sim.revealed ? sim.reference.passes : null;
  const needleT = sim.anim.running || sim.anim.t > 0 ? sim.anim.t : null;
  const need = KNOT_TURNS[sim.knot];
  const mine = { def, tissue: def.tissue, passes: sim.passes, pending: sim.pending, loops: sim.loops, approach: sim.approachMm, reference, showCompare: sim.compare && sim.revealed, needleT };
  // Durante la demostración se dibuja una copia con las pasadas de referencia; el intento del usuario no se toca.
  const props = demo.active ? { ...mine, passes: demo.view.passes, pending: null, loops: demo.view.loops, approach: demo.view.approach, reference: null, showCompare: false, needleT: demo.view.needleT } : mine;
  const half = def.view.half;
  const nextText = sim.total === 0 ? null : sim.full ? null : sim.pending ? `Pasada ${sim.passes.length + 1}: marca la salida` : `Pasada ${sim.passes.length + 1}: marca la entrada`;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className={`space-y-3${!saved ? ' xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start xl:overflow-y-auto' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ModeBar mode={mode} onChange={sim.changeMode} locked={sim.actions.length > 0 || !!saved} />
          <div className="flex flex-wrap items-center gap-3">{activeView === '3d' && useWebgl && <QualitySelect value={quality} onChange={setQuality} />}<ViewToggle view={activeView} onChange={setView} webgl /></div>
        </div>
        {!useWebgl && activeView === '3d' && <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300" role="status" data-testid="aviso-3d-software">Vista 3D por software: tu navegador no tiene WebGL, así que se dibuja sin aceleración (puede ir algo más lenta).{stageFailed && <span> (La escena acelerada falló y se usa esta vista.)</span>}</p>}
        {softFailed && <Notice tone="warn" title="Vista 3D no disponible">No se pudo dibujar la vista 3D; el laboratorio funciona igual sobre el plano 2D. <span className="text-xs text-slate-400">{softFailed}</span></Notice>}
        <div className="relative aspect-square max-h-[72vh] w-full overflow-hidden rounded-2xl border hairline bg-[#071426] sm:aspect-[4/3] xl:max-h-[calc(100vh-31rem)] xl:min-h-[18rem]" data-testid="escenario">
          {activeView === '3d' ? (
            useWebgl ? (
              <SceneBoundary onError={() => setStageFailed(true)} fallback={<div className="p-6 text-sm text-slate-300">No se pudo iniciar la vista 3D.</div>}>
                <Stage size={56} target={[0, 0]} distance={half * (tendon ? 3.6 : 3.3)} quality={quality} bare={tendon} azimuth={tendon ? 1.1 : 0} onPick={locked || tendon ? undefined : (p) => sim.pick(p, true)}
                  split={circle || tendon ? undefined : { gap: GAP0 }} offsetFor={circle || tendon ? undefined : (side) => -side * (sim.approachMm / 2)}>
                  <SutureScene {...props} onPick={locked ? undefined : (p) => sim.pick(p, true)} />
                </Stage>
              </SceneBoundary>
            ) : (
              <SutureSoft {...props} onPick={locked ? undefined : (p) => sim.pick(p, true)} onFail={setSoftFailed} />
            )
          ) : (
            <div className="h-full w-full p-2"><SuturePlan {...props} locked={locked} onPick={(p) => sim.pick(p)} /></div>
          )}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
            {nextText && !locked && <span className="rounded-full bg-black/60 px-3 py-1 text-xs text-cyan-100 backdrop-blur" data-testid="siguiente-marca">{nextText} ({sim.passes.length}/{sim.total})</span>}
            {def.approach && <span className="rounded-full bg-gold/90 px-3 py-1 text-xs font-semibold text-ink font-data" data-testid="indicador">Separación: {(GAP0 - props.approach).toFixed(1).replace('.', ',')} mm</span>}
          </div>
          {activeView === '3d' && <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-slate-400">Clic: entrada y salida · arrastrar: orbitar · rueda: zoom</div>}
        </div>
        <PlayBar kind={sim.anim.running ? 'Aguja' : null} running={sim.anim.running} paused={sim.anim.paused} onPause={sim.pause} onResume={sim.resume} onReset={sim.resetAnim} speed={sim.anim.speed} onSpeed={sim.setSpeed} label="Animación de la aguja" />
        <div className={demo.active ? 'pointer-events-none opacity-50' : ''} aria-hidden={demo.active || undefined}>
        <ActionBar>
          <Button size="sm" variant="ghost" onClick={sim.review} disabled={locked} data-testid="btn-revisar">{tendon ? 'Revisar el tendón' : 'Revisar herida'}</Button>
          <Button size="sm" variant="ghost" onClick={sim.undoPass} disabled={locked || (!sim.passes.length && !sim.pending)}>Deshacer pasada</Button>
          <Button size="sm" variant="ghost" onClick={sim.clearAll} disabled={locked || !sim.passes.length}>Limpiar pasadas</Button>
          <Button size="sm" onClick={sim.confirm} disabled={locked || (def.passCount > 0 ? !sim.full : sim.turns.length < need)} data-testid="btn-confirmar">Confirmar pasadas</Button>
          <Button size="sm" variant="ghost" onClick={sim.play} disabled={def.passCount === 0 ? sim.turns.length < need : !sim.passes.length} data-testid="btn-aguja">{def.passCount === 0 ? 'Cerrar el nudo' : 'Animar la aguja'}</Button>
          <Button size="sm" variant="ghost" onClick={() => sim.setCompare(!sim.compare)} disabled={!sim.revealed} aria-pressed={sim.compare} data-testid="btn-comparar" title={sim.revealed ? undefined : mode === 'evaluacion' ? 'Disponible tras guardar' : 'Pide ayuda para ver la referencia'}>{sim.compare ? 'Ocultar comparación' : 'Comparar'}</Button>
          {mode === 'practica' && !sim.help && !locked && <Button size="sm" variant="ghost" onClick={sim.askHelp} data-testid="btn-ayuda">Pedir ayuda contextual</Button>}
          <span className="ml-auto flex items-center gap-2">
            {sim.error && <span className="text-xs text-danger" role="alert">{sim.error}</span>}
            {!saved ? <Button size="sm" onClick={sim.save} disabled={sim.busy} data-testid="btn-guardar">{sim.busy ? 'Guardando…' : 'Guardar intento'}</Button> : <Button size="sm" variant="ghost" onClick={sim.restart} data-testid="btn-nuevo">Nuevo intento</Button>}
          </span>
        </ActionBar>
        </div>
        {sim.showMeasures && <MeasuresStrip controls={sim.preview.checks} title="Controles" />}
        <p className="text-xs text-slate-400">{SIM_DISCLAIMER} En la vista 3D la profundidad se dibuja comprimida; el valor del modelo es el del control.{tendon ? ' El tendón es un dibujo didáctico: la figura se evalúa como geometría de pasadas, no como reparación de un tendón real.' : ''}</p>
      </div>

      <div className="space-y-4">
        <Panel title="Demostración previa">
          {!demo.active ? (
            <div className="space-y-2">
              <p className="text-sm text-slate-300">Antes de practicar, mira cómo se hace: el programa realiza la técnica completa (pasadas, acercamiento y nudo).</p>
              <Button onClick={demo.start} disabled={mode === 'evaluacion'} data-testid="ver-demo-sutura">▶ Ver cómo se hace</Button>
              {mode === 'evaluacion' && <p className="text-xs text-slate-500">En evaluación no hay demostración: no se muestran pistas ni referencia.</p>}
            </div>
          ) : (
            <div className="space-y-3" data-testid="demo-sutura">
              <p className="text-sm font-medium text-cyan-100" role="status" data-testid="demo-sutura-texto">{demo.caption}</p>
              <div className="h-1.5 overflow-hidden rounded bg-white/10"><span className="block h-full bg-cyan transition-[width] duration-100" style={{ width: `${Math.round(demo.progress * 100)}%` }} /></div>
              {!demo.finished ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={demo.togglePause} aria-pressed={demo.paused} data-testid="demo-sutura-pausa">{demo.paused ? 'Reanudar' : 'Pausa'}</Button>
                  {[0.5, 1, 2].map((v) => <button key={v} onClick={() => demo.setSpeed(v)} aria-pressed={demo.speed === v} data-testid={`demo-sutura-vel-${v}`} className={`rounded-md px-2.5 py-1 font-data text-xs ${demo.speed === v ? 'bg-cyan text-ink' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{String(v).replace('.', ',')}×</button>)}
                  <button className="ml-auto text-xs text-slate-300 underline" onClick={demo.stop} data-testid="demo-sutura-omitir">Omitir y practicar</button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={demo.stop} data-testid="demo-sutura-hazlo">¡Ahora hazlo tú!</Button>
                  <Button variant="ghost" onClick={demo.start} data-testid="demo-sutura-repetir">Ver otra vez</Button>
                </div>
              )}
            </div>
          )}
        </Panel>
        <Panel title={<span>{title} <Badge tone="gold">{MODE_LABEL[mode]}</Badge></span>}>
          <p className="text-sm leading-relaxed text-slate-200" data-testid="consigna">{def.instruction}</p>
        </Panel>

        <Panel title="Pasos">
          <StepList steps={sim.preview.steps} hint={showHint ? def.hint : undefined} />
          {mode === 'evaluacion' && !locked && <p className="mt-3 text-xs text-slate-500">Evaluación: sin pistas ni referencia hasta guardar.</p>}
        </Panel>

        {def.passCount > 0 && (
          <Panel title="Pasadas">
            <div className="space-y-3 text-sm">
              <label className="block"><span className="flex justify-between text-slate-300"><span>Ángulo de entrada (modelo)</span><span className="font-data">{sim.angle}°</span></span>
                <input type="range" min={10} max={90} step={5} value={sim.angle} onChange={(e) => sim.setAngle(+e.target.value)} disabled={locked} className="w-full accent-cyan" data-testid="slider-angulo" /></label>
              <label className="block"><span className="flex justify-between text-slate-300"><span>Profundidad (modelo)</span><span className="font-data">{sim.depth.toFixed(1).replace('.', ',')} mm</span></span>
                <input type="range" min={0.5} max={8} step={0.1} value={sim.depth} onChange={(e) => sim.setDepth(+e.target.value)} disabled={locked} className="w-full accent-cyan" data-testid="slider-profundidad" /></label>
              <p className="text-[11px] text-slate-500">Los valores se fijan al registrar cada pasada. Para cambiarlos en una pasada, deshazla y vuelve a marcarla.</p>
              {sim.passes.length > 0 && (
                <ul className="space-y-1" aria-label="Pasadas registradas">
                  {sim.passes.map((p, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs">
                      <span className="font-data text-slate-200">{i + 1}. {Math.round(p.angle)}° · {p.depth.toFixed(1).replace('.', ',')} mm</span>
                      {def.loopCount > 0 && <label className="flex items-center gap-1.5 text-slate-300"><input type="checkbox" checked={sim.loops.includes(i)} onChange={() => sim.toggleLoop(i)} disabled={locked} data-testid={`bucle-${i}`} />Pasar por el bucle</label>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        )}

        {def.approach && (
          <Panel title={tendon ? 'Acercar los cabos' : 'Acercar los bordes'}>
            <label className="block text-sm"><span className="flex justify-between text-slate-300"><span>Acercamiento</span><span className="font-data">{sim.approachMm.toFixed(1).replace('.', ',')} mm</span></span>
              <input type="range" min={0} max={GAP0 + 2} step={0.1} value={sim.approachMm} onChange={(e) => sim.setApproachMm(+e.target.value)} disabled={locked} className="w-full accent-cyan" data-testid="slider-acercar" /></label>
            <p className="mt-1 text-[11px] text-slate-500">Separación inicial {GAP0} mm. El número no son newtons: es un índice del dibujo. {sim.approach === null ? 'Aún no registrado: mueve el control.' : 'Registrado.'}</p>
          </Panel>
        )}

        <Panel title={`Nudo (${need} vueltas)`}>
          {def.knotChoices && <div className="mb-3 flex gap-2" role="group" aria-label="Tipo de nudo">{def.knotChoices.map((k) => <button key={k} aria-pressed={sim.knot === k} onClick={() => sim.chooseKnot(k)} disabled={locked} className={`rounded-md px-2.5 py-1 text-xs ${sim.knot === k ? 'bg-cyan text-ink' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{KNOT_LABEL[k]}</button>)}</div>}
          {!def.knotChoices && <p className="mb-2 text-xs text-slate-400">{KNOT_LABEL[sim.knot]}{mode === 'evaluacion' && sim.spec.knotChoice ? ' (fijo en evaluación)' : ''}</p>}
          <div className="flex flex-wrap gap-2">
            {sim.knot === 'aberdeen'
              ? <Button size="sm" variant="ghost" onClick={() => sim.addTurn({ kind: 'bucle', dir: 1 })} disabled={locked} data-testid="vuelta-bucle">Añadir bucle</Button>
              : <>
                <Button size="sm" variant="ghost" onClick={() => sim.addTurn({ kind: 'simple', dir: 1 })} disabled={locked} data-testid="vuelta-simple-1">Simple ↻</Button>
                <Button size="sm" variant="ghost" onClick={() => sim.addTurn({ kind: 'simple', dir: -1 })} disabled={locked} data-testid="vuelta-simple-2">Simple ↺</Button>
                <Button size="sm" variant="ghost" onClick={() => sim.addTurn({ kind: 'doble', dir: 1 })} disabled={locked} data-testid="vuelta-doble-1">Doble ↻</Button>
                <Button size="sm" variant="ghost" onClick={() => sim.addTurn({ kind: 'doble', dir: -1 })} disabled={locked} data-testid="vuelta-doble-2">Doble ↺</Button>
              </>}
            <Button size="sm" variant="ghost" onClick={sim.undoTurn} disabled={locked || !sim.turns.length}>Quitar última</Button>
          </div>
          <p className="mt-2 font-data text-xs text-slate-300" data-testid="vueltas">{sim.turns.length ? sim.turns.map((t) => `${t.kind === 'doble' ? 'doble' : t.kind === 'bucle' ? 'bucle' : 'simple'}${t.kind === 'bucle' ? '' : t.dir === 1 ? ' ↻' : ' ↺'}`).join(' → ') : 'Sin vueltas registradas.'}</p>
        </Panel>
      </div>

      {saved && <div className="space-y-4 xl:col-span-2"><PathNext id={id} refreshKey={saved.attempt.id} /><Panel title="Resultado del intento"><ResultCard ev={saved.evaluation} officialScore={saved.attempt.score ?? saved.evaluation.score} officialMatchesPreview={Math.abs((saved.attempt.score ?? 0) - sim.preview.score) < 0.5} attemptId={saved.attempt.id} /></Panel></div>}
    </div>
  );
}
export default SutureLab;
void referenceSubmission;
