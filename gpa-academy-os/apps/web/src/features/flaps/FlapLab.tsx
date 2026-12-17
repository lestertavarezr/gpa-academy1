import { useState } from 'react';
import { deg, FIGURE_FIT_NOTICE, MODE_LABEL, type Mode } from '@gpa/shared';
import { DEMO } from '../../lib/api';
import { PathNext } from '../../pages/PathPage';
import { Badge, Button, Notice, Panel } from '../../components/ui';
import { ActionBar, MeasuresStrip, ModeBar, PlayBar, QualitySelect, ResultCard, SIM_DISCLAIMER, StepList, ViewToggle, type QualityChoice } from '../../components/lab';
import { easeInOut } from './motion';
import { SceneBoundary, Stage, webglAvailable } from '../scene/Stage';
import { useFlapSimulator } from './useSimulator';
import { FlapPlan } from './plan';
import { FlapScene } from './scene';

export function FlapLab({ id, initialMode, initialView = '3d' }: { id: string; initialMode: Mode; initialView?: '3d' | 'plano' }) {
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

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="space-y-3 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start xl:overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ModeBar mode={mode} onChange={sim.changeMode} locked={sim.actions.length > 0 || !!saved} />
          <div className="flex flex-wrap items-center gap-3">{activeView === '3d' && <QualitySelect value={quality} onChange={setQuality} />}<ViewToggle view={activeView} onChange={setView} webgl={webgl && !stageFailed} /></div>
        </div>
        {(!webgl || stageFailed) && <Notice tone="warn" title="Vista 3D no disponible">Tu navegador no pudo iniciar WebGL. El laboratorio funciona igual sobre el plano 2D.</Notice>}
        <div className="relative aspect-square max-h-[72vh] w-full overflow-hidden rounded-2xl border hairline bg-[#071426] sm:aspect-[4/3] xl:max-h-[calc(100vh-31rem)] xl:min-h-[18rem]" data-testid="escenario">
          {activeView === '3d' ? (
            <SceneBoundary onError={() => setStageFailed(true)} fallback={<div className="p-6 text-sm text-slate-300">No se pudo iniciar la vista 3D.</div>}>
              <Stage size={Math.max(56, h * 2.2)} target={[def.view.cx, def.view.cy]} distance={h * 3.6} quality={quality} onPick={locked ? undefined : (p) => { if (document.querySelector('canvas[data-arrastrando]')) return; sim.pick(p); }}>
                <FlapScene {...planProps} drag={dragProps} />
              </Stage>
            </SceneBoundary>
          ) : (
            <div className="h-full w-full p-2"><FlapPlan {...planProps} locked={locked} onPick={sim.pick} onMove={sim.moveMark} onScrubStart={sim.scrubStart} onScrub={sim.scrub} /></div>
          )}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2">
            {nextMark && !locked && <span className="rounded-full bg-black/60 px-3 py-1 text-xs text-cyan-100 backdrop-blur" data-testid="siguiente-marca">Siguiente marca: <b>{nextMark}</b> ({sim.marks.length + 1}/{def.markCount})</span>}
            {indicator && <span className="rounded-full bg-gold/90 px-3 py-1 text-xs font-semibold text-ink font-data" data-testid="indicador">{indicator}</span>}
          </div>
          {activeView === '3d' && <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-slate-400">Clic: marcar · arrastrar la piel: orbitar · arrastrar un colgajo: moverlo · rueda: zoom</div>}
        </div>
        <PlayBar kind={sim.anim.kind === 'incision' ? 'Incisión' : sim.anim.kind === 'transfer' ? 'Transferencia' : null} running={sim.anim.running} paused={sim.anim.paused} onPause={sim.pause} onResume={sim.resume} onReset={sim.resetAnim} speed={sim.anim.speed} onSpeed={sim.setSpeed} label="Animación" />
        <ActionBar note={`Marcas: ${sim.marks.length}/${def.markCount}. Puedes arrastrar una marca en el plano para ajustarla.`}>
          <Button size="sm" variant="ghost" onClick={sim.review} disabled={locked} data-testid="btn-revisar">Revisar caso</Button>
          <Button size="sm" variant="ghost" onClick={sim.undo} disabled={locked || sim.marks.length === 0}>Deshacer marca</Button>
          <Button size="sm" variant="ghost" onClick={sim.clear} disabled={locked || sim.marks.length === 0}>Limpiar marcas</Button>
          <Button size="sm" onClick={sim.confirm} disabled={locked || !sim.complete} data-testid="btn-confirmar">Confirmar diseño</Button>
          <Button size="sm" variant="ghost" onClick={sim.playIncision} disabled={!sim.design} data-testid="btn-incision">Reproducir incisión</Button>
          <Button size="sm" variant="ghost" onClick={sim.transfer} disabled={!sim.design || locked} data-testid="btn-transferir">Transferir colgajo</Button>
          <Button size="sm" variant="ghost" onClick={() => sim.setCompare(!sim.compare)} disabled={!canRef} aria-pressed={sim.compare} data-testid="btn-comparar" title={canRef ? undefined : mode === 'evaluacion' ? 'Disponible tras guardar' : 'Pide ayuda para ver la referencia'}>{sim.compare ? 'Ocultar comparación' : 'Comparar con referencia'}</Button>
          {mode === 'practica' && !sim.help && !locked && <Button size="sm" variant="ghost" onClick={sim.askHelp} data-testid="btn-ayuda">Pedir ayuda contextual</Button>}
          <span className="ml-auto flex items-center gap-2">
            {sim.error && <span className="text-xs text-danger" role="alert">{sim.error}</span>}
            {!saved ? <Button size="sm" onClick={sim.save} disabled={sim.busy} data-testid="btn-guardar">{sim.busy ? 'Guardando…' : 'Guardar intento'}</Button> : <Button size="sm" variant="ghost" onClick={sim.restart} data-testid="btn-nuevo">Nuevo intento</Button>}
          </span>
        </ActionBar>
        {sim.showMeasures && <MeasuresStrip controls={sim.preview.checks} title="Medidas (mm de la figura)" />}
        <p className="text-xs text-slate-400">{SIM_DISCLAIMER}</p>
      </div>

      <div className="space-y-4">
        <Panel title={<span>{def.title} <Badge tone="gold">{MODE_LABEL[mode]}</Badge></span>}>
          <p className="text-sm leading-relaxed text-slate-200" data-testid="consigna">{def.instruction}</p>
          {def.figureFit && <p className="mt-3 rounded-lg border border-gold/30 bg-gold/10 p-2.5 text-xs leading-relaxed text-gold-100" data-testid="aviso-figura">{FIGURE_FIT_NOTICE}</p>}
          {choices && (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <span className="text-slate-300">Ángulo del caso:</span>
              {choices.map((a) => <button key={a} disabled={mode === 'evaluacion' || locked} onClick={() => sim.setAngle(a)} aria-pressed={sim.params.angle === a} className={`rounded-md px-2.5 py-1 font-data text-xs ${sim.params.angle === a ? 'bg-cyan text-ink' : 'bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-40'}`}>{a}°</button>)}
              {mode === 'evaluacion' && <span className="text-xs text-slate-500">(fijo en evaluación)</span>}
            </div>
          )}
        </Panel>

        <Panel title="Pasos">
          <StepList steps={sim.preview.steps} hint={showHint ? def.hint : undefined} />
          {mode === 'evaluacion' && !locked && <p className="mt-3 text-xs text-slate-500">Evaluación: sin pistas ni referencia hasta guardar.</p>}
        </Panel>
      </div>

      {saved && <div className="space-y-4 xl:col-span-2"><PathNext id={id} refreshKey={saved.attempt.id} /><Panel title="Resultado del intento"><ResultCard ev={saved.evaluation} officialScore={saved.attempt.score ?? saved.evaluation.score} officialMatchesPreview={Math.abs((saved.attempt.score ?? 0) - sim.preview.score) < 0.5} attemptId={saved.attempt.id} /></Panel></div>}
    </div>
  );
}
export default FlapLab;
