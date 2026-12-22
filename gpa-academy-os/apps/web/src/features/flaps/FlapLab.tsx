import { useEffect, useRef, useState } from 'react';
import { deg, FIGURE_FIT_NOTICE, MODE_LABEL, type Mode } from '@gpa/shared';
import { PathNext } from '../../pages/PathPage';
import { LabFrame, type LabHeader } from '../../components/labframe';
import { Badge, Button, Notice, Panel, Segmented } from '../../components/ui';
import { ActionBar, MeasuresStrip, ModeBar, PlayBar, QualitySelect, ResultCard, SIM_DISCLAIMER, StepList, ViewToggle, type QualityChoice } from '../../components/lab';
import { easeInOut } from './motion';
import { SceneBoundary, Stage, webglAvailable } from '../scene/Stage';
import { useFlapSimulator } from './useSimulator';
import { FlapPlan } from './plan';
import { FlapScene } from './scene';

export function FlapLab({ id, head, initialMode, initialView = '3d' }: { id: string; head: LabHeader; initialMode: Mode; initialView?: '3d' | 'plano' }) {
  const sim = useFlapSimulator(id, initialMode);
  const webgl = webglAvailable();
  const [view, setView] = useState<'3d' | 'plano'>(webgl ? initialView : 'plano');
  const [stageFailed, setStageFailed] = useState(false);
  const [quality, setQuality] = useState<QualityChoice>('auto');
  const { def, mode, saved } = sim;
  const activeView = view === '3d' && webgl && !stageFailed ? '3d' : 'plano';
  const locked = !!saved;
  const showHint = sim.mode === 'guiado' || (sim.mode === 'practica' && sim.help);
  const canRef = sim.revealed;
  const ek = sim.anim.manual ? sim.anim.k : easeInOut(sim.anim.k);
  const anim = { ...sim.anim, k: ek };
  const t0 = sim.design?.pieces[0]?.transform;
  const indicator = t0 && (sim.anim.kind === 'transfer' || sim.anim.k > 0)
    ? t0.kind === 'rotate' ? `Giro: ${Math.abs(deg(t0.angle) * ek).toFixed(0)}° (${t0.angle < 0 ? 'horario' : 'antihorario'})` : `${def.indicator === 'avance' ? 'Avance' : 'Desplazamiento'}: ${(Math.hypot(t0.vec.x, t0.vec.y) * ek).toFixed(1).replace('.', ',')} mm`
    : null;
  const nextMark = sim.marks.length < def.markCount ? def.markLabels[sim.marks.length] : null;
  const planProps = { def, marks: sim.marks, design: sim.design, refDesign: sim.refDesign, refMarks: sim.refMarks, showRef: canRef, showCompare: sim.compare && canRef, anim };
  const dragProps = { k: sim.anim.k, onStart: sim.scrubStart, onSet: sim.scrub };
  const choices = def.paramChoices?.angle;
  const h = def.view.half;

  // La acción que toca ahora (la del paso activo) va destacada; «Guardar» solo cuando el recorrido está completo.
  const now = sim.preview.steps.find((x) => !x.done)?.id;
  const v = (step: string) => (now === step ? 'primary' : 'ghost') as 'primary' | 'ghost';
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => { if (saved) result.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [saved]);

  return (
    <LabFrame head={head} flow label={`Laboratorio con puntaje: ${def.title}`}>
      <div className="lab-flow">
      <div className="lab-main-col">
        {(!webgl || stageFailed) && <Notice tone="warn" title="Vista 3D no disponible">Tu navegador no pudo iniciar WebGL. El laboratorio funciona igual sobre el plano 2D.</Notice>}
        <div className="lab-stage" data-testid="escenario">
          {activeView === '3d' ? (
            <SceneBoundary onError={() => setStageFailed(true)} fallback={<div className="p-6 text-sm text-fg-2">No se pudo iniciar la vista 3D.</div>}>
              <Stage size={Math.max(56, h * 2.2)} target={[def.view.cx, def.view.cy]} distance={h * 3.6} quality={quality} onPick={locked ? undefined : (p) => { if (document.querySelector('canvas[data-arrastrando]')) return; sim.pick(p); }}>
                <FlapScene {...planProps} drag={dragProps} />
              </Stage>
            </SceneBoundary>
          ) : (
            <div className="h-full w-full"><FlapPlan {...planProps} locked={locked} onPick={sim.pick} onMove={sim.moveMark} onScrubStart={sim.scrubStart} onScrub={sim.scrub} /></div>
          )}
          <div className="absolute right-3 top-3 z-10 flex items-center gap-2">{activeView === '3d' && <span className="hidden sm:block"><QualitySelect value={quality} onChange={setQuality} /></span>}<ViewToggle view={activeView} onChange={setView} webgl={webgl && !stageFailed} /></div>
        </div>
        <div className="lab-status">
          {nextMark && !locked && <span className="lab-pill" data-testid="siguiente-marca">Siguiente marca: <b>{nextMark}</b> ({sim.marks.length + 1}/{def.markCount})</span>}
          {indicator && <span className="lab-pill font-data font-medium" data-testid="indicador">{indicator}</span>}
        </div>
        <ActionBar note={activeView === '3d' ? 'Clic: marcar. Arrastra la piel para girar o un colgajo para moverlo.' : `Marcas: ${sim.marks.length}/${def.markCount}. Arrastra una marca para ajustarla.`}
          play={<PlayBar kind={sim.anim.kind === 'incision' ? 'Incisión' : sim.anim.kind === 'transfer' ? 'Transferencia' : null} running={sim.anim.running} paused={sim.anim.paused} onPause={sim.pause} onResume={sim.resume} onReset={sim.resetAnim} speed={sim.anim.speed} onSpeed={sim.setSpeed} label="Animación" />}>
          <Button size="sm" variant={v('revisar')} onClick={sim.review} disabled={locked} data-testid="btn-revisar">Revisar caso</Button>
          <Button size="sm" variant="ghost" onClick={sim.undo} disabled={locked || sim.marks.length === 0}>Deshacer marca</Button>
          <Button size="sm" variant="ghost" onClick={sim.clear} disabled={locked || sim.marks.length === 0}>Limpiar marcas</Button>
          <Button size="sm" variant={v('confirmar')} onClick={sim.confirm} disabled={locked || !sim.complete} data-testid="btn-confirmar">Confirmar diseño</Button>
          <Button size="sm" variant="ghost" onClick={sim.playIncision} disabled={!sim.design} data-testid="btn-incision">Reproducir incisión</Button>
          <Button size="sm" variant={v('mover')} onClick={sim.transfer} disabled={!sim.design || locked} data-testid="btn-transferir">Transferir colgajo</Button>
          <Button size="sm" variant="ghost" onClick={() => sim.setCompare(!sim.compare)} disabled={!canRef} aria-pressed={sim.compare} data-testid="btn-comparar" title={canRef ? undefined : mode === 'evaluacion' ? 'Disponible tras guardar' : 'Pide ayuda para ver la referencia'}>{sim.compare ? 'Ocultar comparación' : 'Comparar con referencia'}</Button>
          {mode === 'practica' && !sim.help && !locked && <Button size="sm" variant="ghost" onClick={sim.askHelp} data-testid="btn-ayuda">Pedir ayuda contextual</Button>}
          <span className="ml-auto flex items-center gap-2">
            {sim.error && <span className="text-xs text-danger" role="alert">{sim.error}</span>}
            {!saved ? <Button size="sm" variant={now ? 'ghost' : 'primary'} onClick={sim.save} disabled={sim.busy} data-testid="btn-guardar">{sim.busy ? 'Guardando…' : 'Guardar intento'}</Button> : <Button size="sm" variant="ghost" onClick={sim.restart} data-testid="btn-nuevo">Nuevo intento</Button>}
          </span>
        </ActionBar>
        {saved && <div ref={result} className="scroll-mt-3 space-y-4"><PathNext id={id} refreshKey={saved.attempt.id} /><Panel title="Resultado del intento"><ResultCard ev={saved.evaluation} officialScore={saved.attempt.score ?? saved.evaluation.score} officialMatchesPreview={Math.abs((saved.attempt.score ?? 0) - sim.preview.score) < 0.5} attemptId={saved.attempt.id} /></Panel></div>}
        {sim.showMeasures && <MeasuresStrip controls={sim.preview.checks} title="Medidas (mm de la figura)" />}
        <p className="text-[13px] leading-relaxed text-fg-3">{SIM_DISCLAIMER}</p>
      </div>

      <aside className="lab-side" aria-label="Guía del laboratorio">
        <ModeBar mode={mode} onChange={sim.changeMode} locked={sim.actions.length > 0 || !!saved} />
        <Panel title={<span>{def.title} <Badge tone="gold">{MODE_LABEL[mode]}</Badge></span>}>
          <p className="text-sm leading-relaxed text-fg-2" data-testid="consigna">{def.instruction}</p>
          {def.figureFit && <p className="mt-3 rounded-lg border border-gold/40 bg-gold/10 p-3 text-[13px] leading-relaxed text-warn" data-testid="aviso-figura">{FIGURE_FIT_NOTICE}</p>}
          {choices && (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <span className="text-fg-2">Ángulo del caso:</span>
              <Segmented size="sm" label="Ángulo del caso" value={String(sim.params.angle)} onChange={(a) => sim.setAngle(+a)} items={choices.map((a) => ({ id: String(a), label: `${a}°`, disabled: mode === 'evaluacion' || locked }))} />
              {mode === 'evaluacion' && <span className="text-xs text-fg-3">(fijo en evaluación)</span>}
            </div>
          )}
        </Panel>

        <Panel title="Pasos">
          <StepList steps={sim.preview.steps} hint={showHint ? def.hint : undefined} />
          {mode === 'evaluacion' && !locked && <p className="mt-3 text-xs text-fg-3">Evaluación: sin pistas ni referencia hasta guardar.</p>}
        </Panel>
      </aside>
      </div>
    </LabFrame>
  );
}
export default FlapLab;
