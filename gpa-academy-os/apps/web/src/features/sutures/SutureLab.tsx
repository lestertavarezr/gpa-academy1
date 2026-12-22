import { useEffect, useRef, useState } from 'react';
import { GAP0, KNOT_LABEL, KNOT_TURNS, MODE_LABEL, referenceSubmission, type Mode } from '@gpa/shared';
import { PathNext } from '../../pages/PathPage';
import { Icon } from '../../components/icons';
import { LabFrame, type LabHeader } from '../../components/labframe';
import { Badge, Button, Notice, Panel, Segmented } from '../../components/ui';
import { ActionBar, MeasuresStrip, ModeBar, PlayBar, QualitySelect, ResultCard, SIM_DISCLAIMER, StepList, ViewToggle, type QualityChoice } from '../../components/lab';
import { SceneBoundary, Stage, webglAvailable } from '../scene/Stage';
import { useSutureLab } from './useSutureLab';
import { useSutureDemo } from './useSutureDemo';
import { SuturePlan } from './plan';
import { SutureScene } from './scene';
import { SutureSoft } from './SutureSoft';

export function SutureLab({ id, head, initialMode, initialView = '3d' }: { id: string; head: LabHeader; initialMode: Mode; initialView?: '3d' | 'plano' }) {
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

  // La acción que toca ahora (la del paso activo) va destacada; «Guardar» solo cuando el recorrido está completo.
  const now = sim.preview.steps.find((x) => !x.done)?.id;
  const v = (step: string) => (now === step ? 'primary' : 'ghost') as 'primary' | 'ghost';
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => { if (saved) result.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [saved]);

  return (
    <LabFrame head={head} flow label={`Laboratorio de sutura: ${head.p.name}`} soft={!useWebgl && activeView === '3d' ? { detail: stageFailed ? 'La escena acelerada falló y se usa esta vista.' : null } : null}>
      <div className="lab-flow">
      <div className="lab-main-col">
        {softFailed && <Notice tone="warn" title="Vista 3D no disponible">No se pudo dibujar la vista 3D; el laboratorio funciona igual sobre el plano 2D. <span className="text-xs text-fg-3">{softFailed}</span></Notice>}
        <div className="lab-stage" data-testid="escenario">
          {activeView === '3d' ? (
            useWebgl ? (
              <SceneBoundary onError={() => setStageFailed(true)} fallback={<div className="p-6 text-sm text-fg-2">No se pudo iniciar la vista 3D.</div>}>
                <Stage size={56} target={[0, 0]} distance={half * (tendon ? 3.6 : 3.3)} quality={quality} bare={tendon} azimuth={tendon ? 1.1 : 0} onPick={locked || tendon ? undefined : (p) => sim.pick(p, true)}
                  split={circle || tendon ? undefined : { gap: GAP0 }} offsetFor={circle || tendon ? undefined : (side) => -side * (sim.approachMm / 2)}>
                  <SutureScene {...props} onPick={locked ? undefined : (p) => sim.pick(p, true)} />
                </Stage>
              </SceneBoundary>
            ) : (
              <SutureSoft {...props} onPick={locked ? undefined : (p) => sim.pick(p, true)} onFail={setSoftFailed} />
            )
          ) : (
            <div className="h-full w-full"><SuturePlan {...props} locked={locked} onPick={(p) => sim.pick(p)} /></div>
          )}
          <div className="absolute right-3 top-3 z-10 flex items-center gap-2">{activeView === '3d' && useWebgl && <span className="hidden sm:block"><QualitySelect value={quality} onChange={setQuality} /></span>}<ViewToggle view={activeView} onChange={setView} webgl /></div>
        </div>
        <div className="lab-status">
          {nextText && !locked && <span className="lab-pill" data-testid="siguiente-marca">{nextText} ({sim.passes.length}/{sim.total})</span>}
          {def.approach && <span className="lab-pill font-data font-medium" data-testid="indicador">Separación: {(GAP0 - props.approach).toFixed(1).replace('.', ',')} mm</span>}
        </div>
        <div className={demo.active ? 'pointer-events-none opacity-50' : ''} aria-hidden={demo.active || undefined}>
        <ActionBar note={activeView === '3d' ? 'Clic: entrada y salida. Arrastra para girar la vista.' : 'Clic: entrada y salida de cada pasada.'}
          play={<PlayBar kind={sim.anim.running ? 'Aguja' : null} running={sim.anim.running} paused={sim.anim.paused} onPause={sim.pause} onResume={sim.resume} onReset={sim.resetAnim} speed={sim.anim.speed} onSpeed={sim.setSpeed} label="Animación de la aguja" />}>
          <Button size="sm" variant={v('revisar')} onClick={sim.review} disabled={locked} data-testid="btn-revisar">{tendon ? 'Revisar el tendón' : 'Revisar herida'}</Button>
          <Button size="sm" variant="ghost" onClick={sim.undoPass} disabled={locked || (!sim.passes.length && !sim.pending)}>Deshacer pasada</Button>
          <Button size="sm" variant="ghost" onClick={sim.clearAll} disabled={locked || !sim.passes.length}>Limpiar pasadas</Button>
          <Button size="sm" variant={v('confirmar')} onClick={sim.confirm} disabled={locked || (def.passCount > 0 ? !sim.full : sim.turns.length < need)} data-testid="btn-confirmar">Confirmar pasadas</Button>
          <Button size="sm" variant={v('mover')} onClick={sim.play} disabled={def.passCount === 0 ? sim.turns.length < need : !sim.passes.length} data-testid="btn-aguja">{def.passCount === 0 ? 'Cerrar el nudo' : 'Animar la aguja'}</Button>
          <Button size="sm" variant="ghost" onClick={() => sim.setCompare(!sim.compare)} disabled={!sim.revealed} aria-pressed={sim.compare} data-testid="btn-comparar" title={sim.revealed ? undefined : mode === 'evaluacion' ? 'Disponible tras guardar' : 'Pide ayuda para ver la referencia'}>{sim.compare ? 'Ocultar comparación' : 'Comparar'}</Button>
          {mode === 'practica' && !sim.help && !locked && <Button size="sm" variant="ghost" onClick={sim.askHelp} data-testid="btn-ayuda">Pedir ayuda contextual</Button>}
          <span className="ml-auto flex items-center gap-2">
            {sim.error && <span className="text-xs text-danger" role="alert">{sim.error}</span>}
            {!saved ? <Button size="sm" variant={now ? 'ghost' : 'primary'} onClick={sim.save} disabled={sim.busy} data-testid="btn-guardar">{sim.busy ? 'Guardando…' : 'Guardar intento'}</Button> : <Button size="sm" variant="ghost" onClick={sim.restart} data-testid="btn-nuevo">Nuevo intento</Button>}
          </span>
        </ActionBar>
        </div>
        {saved && <div ref={result} className="scroll-mt-3 space-y-4"><PathNext id={id} refreshKey={saved.attempt.id} /><Panel title="Resultado del intento"><ResultCard ev={saved.evaluation} officialScore={saved.attempt.score ?? saved.evaluation.score} officialMatchesPreview={Math.abs((saved.attempt.score ?? 0) - sim.preview.score) < 0.5} attemptId={saved.attempt.id} /></Panel></div>}
        {sim.showMeasures && <MeasuresStrip controls={sim.preview.checks} title="Controles" />}
        <p className="text-[13px] leading-relaxed text-fg-3">{SIM_DISCLAIMER} En la vista 3D la profundidad se dibuja comprimida; el valor del modelo es el del control.{tendon ? ' El tendón es un dibujo didáctico: la figura se evalúa como geometría de pasadas, no como reparación de un tendón real.' : ''}</p>
      </div>

      <aside className="lab-side" aria-label="Guía del laboratorio">
        <ModeBar mode={mode} onChange={sim.changeMode} locked={sim.actions.length > 0 || !!saved} />
        <Panel title="Demostración previa">
          {!demo.active ? (
            <div className="space-y-2">
              <p className="text-sm text-fg-2">Antes de practicar, mira cómo se hace: el programa realiza la técnica completa (pasadas, acercamiento y nudo).</p>
              <Button variant="ghost" className="w-full" onClick={demo.start} disabled={mode === 'evaluacion'} data-testid="ver-demo-sutura"><Icon name="reproducir" size={18} />Ver cómo se hace</Button>
              {mode === 'evaluacion' && <p className="text-xs text-fg-3">En evaluación no hay demostración: no se muestran pistas ni referencia.</p>}
            </div>
          ) : (
            <div className="space-y-3" data-testid="demo-sutura">
              <p className="text-sm font-medium text-accent" role="status" data-testid="demo-sutura-texto">{demo.caption}</p>
              <div className="h-1.5 overflow-hidden rounded bg-fg/10"><span className="block h-full bg-cyan transition-[width] duration-100" style={{ width: `${Math.round(demo.progress * 100)}%` }} /></div>
              {!demo.finished ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={demo.togglePause} aria-pressed={demo.paused} data-testid="demo-sutura-pausa">{demo.paused ? 'Reanudar' : 'Pausa'}</Button>
                  <Segmented size="sm" label="Velocidad de la demostración" value={String(demo.speed)} onChange={(x) => demo.setSpeed(+x)} items={[0.5, 1, 2].map((x) => ({ id: String(x), label: `${String(x).replace('.', ',')}×`, testid: `demo-sutura-vel-${x}` }))} />
                  <button className="ml-auto min-h-9 text-[13px] text-accent underline underline-offset-4 pointer-coarse:min-h-11" onClick={demo.stop} data-testid="demo-sutura-omitir">Omitir y practicar</button>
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
        <Panel title={<span>{head.p.name} <Badge tone="gold">{MODE_LABEL[mode]}</Badge></span>}>
          <p className="text-sm leading-relaxed text-fg-2" data-testid="consigna">{def.instruction}</p>
        </Panel>

        <Panel title="Pasos">
          <StepList steps={sim.preview.steps} hint={showHint ? def.hint : undefined} />
          {mode === 'evaluacion' && !locked && <p className="mt-3 text-xs text-fg-3">Evaluación: sin pistas ni referencia hasta guardar.</p>}
        </Panel>

        {def.passCount > 0 && (
          <Panel title="Pasadas">
            <div className="space-y-3 text-sm">
              <label className="block"><span className="flex justify-between text-fg-2"><span>Ángulo de entrada (modelo)</span><span className="font-data">{sim.angle}°</span></span>
                <input type="range" min={10} max={90} step={5} value={sim.angle} onChange={(e) => sim.setAngle(+e.target.value)} disabled={locked} className="w-full" data-testid="slider-angulo" /></label>
              <label className="block"><span className="flex justify-between text-fg-2"><span>Profundidad (modelo)</span><span className="font-data">{sim.depth.toFixed(1).replace('.', ',')} mm</span></span>
                <input type="range" min={0.5} max={8} step={0.1} value={sim.depth} onChange={(e) => sim.setDepth(+e.target.value)} disabled={locked} className="w-full" data-testid="slider-profundidad" /></label>
              <p className="text-xs text-fg-3">Los valores se fijan al registrar cada pasada. Para cambiarlos en una pasada, deshazla y vuelve a marcarla.</p>
              {sim.passes.length > 0 && (
                <ul className="space-y-1" aria-label="Pasadas registradas">
                  {sim.passes.map((p, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-fg/5 px-2.5 py-1.5 text-xs">
                      <span className="font-data text-fg-2">{i + 1}. {Math.round(p.angle)}° · {p.depth.toFixed(1).replace('.', ',')} mm</span>
                      {def.loopCount > 0 && <label className="flex items-center gap-1.5 text-fg-2"><input type="checkbox" checked={sim.loops.includes(i)} onChange={() => sim.toggleLoop(i)} disabled={locked} data-testid={`bucle-${i}`} />Pasar por el bucle</label>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        )}

        {def.approach && (
          <Panel title={tendon ? 'Acercar los cabos' : 'Acercar los bordes'}>
            <label className="block text-sm"><span className="flex justify-between text-fg-2"><span>Acercamiento</span><span className="font-data">{sim.approachMm.toFixed(1).replace('.', ',')} mm</span></span>
              <input type="range" min={0} max={GAP0 + 2} step={0.1} value={sim.approachMm} onChange={(e) => sim.setApproachMm(+e.target.value)} disabled={locked} className="w-full" data-testid="slider-acercar" /></label>
            <p className="mt-1 text-xs text-fg-3">Separación inicial {GAP0} mm. El número no son newtons: es un índice del dibujo. {sim.approach === null ? 'Aún no registrado: mueve el control.' : 'Registrado.'}</p>
          </Panel>
        )}

        <Panel title={`Nudo (${need} vueltas)`}>
          {def.knotChoices && <div className="mb-3 flex gap-2" role="group" aria-label="Tipo de nudo">{def.knotChoices.map((k) => <Button key={k} size="sm" variant={sim.knot === k ? 'primary' : 'ghost'} aria-pressed={sim.knot === k} onClick={() => sim.chooseKnot(k)} disabled={locked}>{KNOT_LABEL[k]}</Button>)}</div>}
          {!def.knotChoices && <p className="mb-2 text-xs text-fg-3">{KNOT_LABEL[sim.knot]}{mode === 'evaluacion' && sim.spec.knotChoice ? ' (fijo en evaluación)' : ''}</p>}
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
          <p className="mt-2 font-data text-xs text-fg-2" data-testid="vueltas">{sim.turns.length ? sim.turns.map((t) => `${t.kind === 'doble' ? 'doble' : t.kind === 'bucle' ? 'bucle' : 'simple'}${t.kind === 'bucle' ? '' : t.dir === 1 ? ' ↻' : ' ↺'}`).join(' → ') : 'Sin vueltas registradas.'}</p>
        </Panel>
      </aside>
      </div>
    </LabFrame>
  );
}
export default SutureLab;
void referenceSubmission;
