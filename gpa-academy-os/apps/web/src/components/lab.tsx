import { useState, type ReactNode } from 'react';
import { MODE_HELP, MODE_LABEL, MODES, type Control, type AttemptEvaluation, type Mode, type StepStatus } from '@gpa/shared';
import { DEMO } from '../lib/api';
import { Badge, Bar, Button, Notice, Tabs, fmtScore } from './ui';

export const SIM_DISCLAIMER = `Comportamiento simulado: el laboratorio compara tus marcas con una construcción geométrica sobre una figura de práctica. No reproduce la biomecánica real del tejido y los milímetros no son medidas clínicas.${DEMO ? ' Modo demostración: el puntaje se calcula en tu navegador y no tiene valor oficial.' : ' El puntaje oficial lo valida el servidor.'}`;

export function ModeBar({ mode, onChange, locked }: { mode: Mode; onChange: (m: Mode) => void; locked?: boolean }) {
  return (
    <div>
      <Tabs label="Modo de simulación" value={mode} onChange={onChange} items={MODES.map((m) => ({ id: m, label: MODE_LABEL[m] }))} />
      <p className="mt-2 max-w-2xl text-xs text-slate-400" data-testid="ayuda-modo">{MODE_HELP[mode]}{locked ? ' (Cambiar de modo reinicia el intento.)' : ''}</p>
    </div>
  );
}

export function ViewToggle({ view, onChange, webgl }: { view: '3d' | 'plano'; onChange: (v: '3d' | 'plano') => void; webgl: boolean }) {
  return (
    <div className="inline-flex rounded-lg border hairline bg-black/30 p-0.5 text-xs" role="group" aria-label="Vista">
      <button data-testid="vista-3d" disabled={!webgl} title={webgl ? undefined : 'WebGL no está disponible en este navegador'} aria-pressed={view === '3d'} onClick={() => onChange('3d')} className={`rounded-md px-3 py-1.5 font-medium ${view === '3d' ? 'bg-cyan text-ink' : 'text-slate-300 hover:bg-white/10 disabled:text-slate-600'}`}>Vista 3D</button>
      <button data-testid="vista-plano" aria-pressed={view === 'plano'} onClick={() => onChange('plano')} className={`rounded-md px-3 py-1.5 font-medium ${view === 'plano' ? 'bg-cyan text-ink' : 'text-slate-300 hover:bg-white/10'}`}>Plano</button>
    </div>
  );
}

/** Botonera de acciones pegada al simulador (debajo de la escena). */
export function ActionBar({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-xl border hairline bg-black/25 p-2.5" role="toolbar" aria-label="Acciones" data-testid="acciones">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {note && <p className="mt-2 text-[11px] text-slate-500">{note}</p>}
    </div>
  );
}

const MEASURES_FOOT = DEMO ? 'Vista previa en tu navegador (modo demostración, sin servidor).' : 'Vista previa del navegador; el puntaje válido lo calcula el servidor.';

const fmtVal = (c: Control) => (c.measured === null ? '—' : `${(Math.round(c.measured * 10) / 10).toString().replace('.', ',')}${c.unit ? ' ' + c.unit : ''}`);

/** Medidas en fichas compactas justo debajo de las acciones: cerca del simulador y sin taparlo. */
export function MeasuresStrip({ controls, title = 'Medidas' }: { controls: Control[]; title?: string }) {
  const ok = controls.filter((c) => c.achieved).length;
  return (
    <div className="rounded-xl border hairline bg-black/25 p-2.5" data-testid="medidas">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-cyan-300"><span>{title}</span><span className="font-data font-normal normal-case text-slate-400">{ok}/{controls.length} en banda</span></div>
      <ul className="flex flex-wrap gap-1.5" aria-label={title}>
        {controls.map((c) => (
          <li key={c.id} data-testid={`control-${c.id}`} title={c.label} className={`flex max-w-full items-baseline gap-1.5 rounded-md border px-2 py-1 text-[11px] leading-tight ${c.measured === null ? 'border-white/10 text-slate-400' : c.achieved ? 'border-ok/40 bg-ok/10 text-slate-100' : 'border-gold/40 bg-gold/10 text-gold-100'}`}>
            <span className="truncate">{c.label}</span><b className="shrink-0 font-data font-medium">{fmtVal(c)}</b>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[10px] text-slate-500">{MEASURES_FOOT}</p>
    </div>
  );
}

export type QualityChoice = 'auto' | 'reduced' | 'balanced' | 'high';
const QUALITY_LABEL: Record<QualityChoice, string> = { auto: 'Auto', high: 'Alta', balanced: 'Media', reduced: 'Baja' };
export function QualitySelect({ value, onChange }: { value: QualityChoice; onChange: (q: QualityChoice) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-xs text-slate-300">Calidad 3D
      <select data-testid="calidad-3d" value={value} onChange={(e) => onChange(e.target.value as QualityChoice)} className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white focus:border-cyan focus:outline-none">
        {(['auto', 'high', 'balanced', 'reduced'] as QualityChoice[]).map((q) => <option key={q} value={q}>{QUALITY_LABEL[q]}</option>)}
      </select>
    </label>
  );
}

export function StepList({ steps, hint }: { steps: StepStatus[]; hint?: ReactNode }) {
  const active = steps.findIndex((s) => !s.done);
  return (
    <ol className="space-y-1.5" aria-label="Pasos">
      {steps.map((s, i) => (
        <li key={s.id} className={`flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-sm ${i === active ? 'bg-cyan/10 ring-1 ring-cyan/30' : ''}`} aria-current={i === active ? 'step' : undefined}>
          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${s.done ? 'bg-ok text-ink' : i === active ? 'bg-cyan text-ink' : 'bg-white/10 text-slate-400'}`}>{s.done ? '✓' : i + 1}</span>
          <div className="min-w-0"><div className={s.done ? 'text-slate-300' : 'text-white'}>{s.label}</div>{i === active && hint && <div className="mt-1 text-xs leading-relaxed text-cyan-200/90" data-testid="pista">{hint}</div>}</div>
        </li>
      ))}
    </ol>
  );
}

export function SpeedControls({ speed, onSpeed }: { speed: number; onSpeed: (s: number) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Velocidad">
      {[0.25, 0.5, 1].map((s) => <button key={s} aria-pressed={speed === s} onClick={() => onSpeed(s)} className={`rounded-md px-2 py-1 text-xs font-medium font-data ${speed === s ? 'bg-gold text-ink' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{String(s).replace('.', ',')}×</button>)}
    </div>
  );
}

export function ControlsTable({ controls, compact }: { controls: Control[]; compact?: boolean }) {
  return (
    <ul className="space-y-2" aria-label="Controles">
      {controls.map((c) => (
        <li key={c.id} className="text-sm" data-testid={`control-${c.id}`}>
          <div className="flex items-start justify-between gap-3">
            <span className={c.measured === null ? 'text-slate-400' : c.achieved ? 'text-slate-100' : 'text-gold-300'}>{c.label}</span>
            <span className="shrink-0 font-data text-xs text-slate-300">{c.measured === null ? '—' : `${(Math.round(c.measured * 10) / 10).toString().replace('.', ',')}${c.unit ? ' ' + c.unit : ''}`}</span>
          </div>
          {!compact && <div className="mt-1"><Bar value={c.score * 100} tone={c.achieved ? 'ok' : c.score > 0.4 ? 'gold' : 'danger'} label={c.label} /></div>}
        </li>
      ))}
    </ul>
  );
}

export function ResultCard({ ev, officialScore, officialMatchesPreview, attemptId }: { ev: AttemptEvaluation; officialScore: number; officialMatchesPreview: boolean | null; attemptId?: string }) {
  return (
    <div className="space-y-4" data-testid="resultado">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 border-cyan bg-cyan/10"><span data-testid="puntaje-oficial" className="font-display text-3xl font-semibold font-data">{fmtScore(officialScore)}</span><span className="text-[10px] uppercase tracking-wider text-slate-400">de 100</span></div>
        <div className="min-w-0 text-sm text-slate-300">
          <div className="font-display text-lg text-white">{DEMO ? 'Puntaje (calculado en tu navegador)' : 'Puntaje oficial (servidor)'}</div>
          {officialMatchesPreview !== null && <div className="text-xs text-slate-400">{DEMO ? 'Modo demostración: no hay servidor; es el mismo motor que usaría la API.' : officialMatchesPreview ? 'Coincide con la vista previa de tu navegador.' : 'Difiere de la vista previa: el número válido es el del servidor.'}</div>}
          {attemptId && <div className="text-xs text-slate-500">Intento {attemptId.slice(0, 8)} guardado.</div>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[['Pasos', `${ev.stepsCompleted}/${ev.stepsTotal}`, 22], ['Precisión', `${fmtScore(ev.accuracy)} %`, 43], [ev.closureLabel, `${fmtScore(ev.closure)} %`, 25], ['Secuencia', `${fmtScore(ev.sequence)} %`, 10]].map(([l, v, w]) => (
          <div key={String(l)} className="rounded-xl border hairline bg-black/20 p-3"><div className="text-[11px] uppercase tracking-wider text-slate-400">{l}</div><div className="font-data text-lg text-white">{v}</div><div className="text-[10px] text-slate-500">peso {w} %</div></div>
        ))}
      </div>
      <p className="text-xs text-slate-400">{ev.closureDetail}</p>
      {ev.sequenceViolations > 0 && <Notice tone="warn">Saltos de secuencia: {ev.sequenceViolations}. Ayudas contextuales: {ev.helpUsed} (la ayuda no cambia el puntaje).</Notice>}
      <div className="grid gap-5 md:grid-cols-2">
        <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">Retroalimentación</h4><ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">{ev.feedback.map((f) => <li key={f}>{f}</li>)}</ul>
          {ev.areasToImprove.length > 0 && <div className="mt-3"><h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gold-300">Áreas a reforzar</h4><div className="flex flex-wrap gap-1.5">{ev.areasToImprove.map((a) => <Badge key={a} tone="gold">{a}</Badge>)}</div></div>}</div>
        <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">Controles</h4><ControlsTable controls={ev.checks} /></div>
      </div>
    </div>
  );
}

export function PlayBar({ kind, running, paused, onPause, onResume, onReset, speed, onSpeed, label }: { kind: string | null; running: boolean; paused: boolean; onPause: () => void; onResume: () => void; onReset: () => void; speed: number; onSpeed: (s: number) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={label}>
      <Button size="sm" variant="ghost" onClick={paused ? onResume : onPause} disabled={!running} data-testid="btn-pausa">{paused ? 'Reanudar' : 'Pausa'}</Button>
      <Button size="sm" variant="ghost" onClick={onReset} data-testid="btn-reiniciar-anim">Reiniciar</Button>
      <SpeedControls speed={speed} onSpeed={onSpeed} />
      {kind && <span className="text-xs text-slate-400">{kind}</span>}
    </div>
  );
}
