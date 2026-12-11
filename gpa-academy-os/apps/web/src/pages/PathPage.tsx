import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LEARNING_PATH, MODE_LABEL, PATH_STEP_IDS, STAGE_LABEL, STAGE_MIN, computePathProgress, type Mode, type PathAttempt, type StepProgress } from '@gpa/shared';
import { Badge, Bar, Button, Notice, PageHeader, Panel, Spinner, fmtScore } from '../components/ui';
import { useFetch } from '../lib/useFetch';
import type { ProcedureCard } from '../lib/types';

const DIFF_TONE = { básica: 'ok', intermedia: 'gold', avanzada: 'cyan' } as const;
const CTA: Record<Mode, string> = { guiado: 'Empezar en modo guiado', practica: 'Seguir en modo práctica', evaluacion: 'Presentar la evaluación' };

export function usePathProgress(refresh?: string) {
  // El servidor agrega el mejor puntaje por técnica y modo: la ruta no depende del tope de intentos del historial.
  const att = useFetch<{ attempts: PathAttempt[]; exampleCompleted: number }>(`/api/me/path-progress${refresh ? `?r=${refresh}` : ''}`);
  const progress = useMemo(() => computePathProgress(att.data?.attempts ?? []), [att.data]);
  return { ...att, progress, exampleCount: att.data?.exampleCompleted ?? 0 };
}

function Dots({ s }: { s: StepProgress }) {
  const items: [Mode, string][] = [['guiado', 'G'], ['practica', 'P'], ['evaluacion', 'E']];
  return (
    <div className="flex items-center gap-1.5" aria-label={`Avance: ${STAGE_LABEL[s.stage]}`}>
      {items.map(([m, l]) => {
        const best = s.best[m]; const ok = best !== null && best >= STAGE_MIN[m];
        return <span key={m} title={`${MODE_LABEL[m]}: ${best === null ? 'sin intentos' : `mejor ${fmtScore(best)} (mínimo ${STAGE_MIN[m]})`}`}
          className={`flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold font-data ${ok ? 'bg-ok text-ink' : best !== null ? 'bg-gold/20 text-gold-200' : 'bg-white/8 text-slate-400'}`}>{ok ? '✓' : l}{best !== null && !ok ? ` ${Math.round(best)}` : ''}</span>;
      })}
    </div>
  );
}

export function PathPage() {
  const { progress, loading, error, exampleCount } = usePathProgress();
  const proc = useFetch<{ procedures: ProcedureCard[] }>('/api/procedures');
  const byId = useMemo(() => new Map((proc.data?.procedures ?? []).map((p) => [p.id, p])), [proc.data]);
  const [open, setOpen] = useState<string | null>(null);
  const nextLevel = progress.next?.levelId ?? LEARNING_PATH[LEARNING_PATH.length - 1].id;
  const shown = (id: string) => (open ?? nextLevel) === id;
  const next = progress.next ? byId.get(progress.next.procedureId) : null;
  const pct = Math.round((progress.mastered / progress.total) * 100);

  return (
    <>
      <PageHeader title="Ruta de aprendizaje" subtitle={`Las ${PATH_STEP_IDS.length} técnicas interactivas, ordenadas de lo más básico a lo más complejo, en ${LEARNING_PATH.length} niveles. La ruta recomienda un orden; puedes abrir cualquier técnica cuando quieras.`} />
      <Notice tone="warn" className="mb-5" title="Orden didáctico, no currículo clínico">El orden y los umbrales de la ruta son una propuesta pendiente de revisión por el cirujano responsable. Son para practicar sobre una figura de práctica y no constituyen una recomendación clínica.</Notice>
      {loading && <Spinner />}{error && <Notice tone="error">{error}</Notice>}
      {!loading && (
        <div className="space-y-5">
          <Panel>
            <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <div className="flex flex-wrap items-baseline gap-3"><span className="font-display text-4xl font-semibold font-data" data-testid="ruta-dominadas">{progress.mastered}<span className="text-xl text-slate-400">/{progress.total}</span></span><span className="text-sm text-slate-300">técnicas dominadas ({pct} %)</span></div>
                <div className="mt-3"><Bar value={pct} tone="cyan" label="Avance de la ruta" /></div>
                <p className="mt-3 text-xs leading-relaxed text-slate-400">Cada técnica tiene tres escalones: <b className="text-slate-200">G</b> guiado (≥ {STAGE_MIN.guiado}), <b className="text-slate-200">P</b> práctica (≥ {STAGE_MIN.practica}) y <b className="text-slate-200">E</b> evaluación (≥ {STAGE_MIN.evaluacion}). Se domina al aprobar la evaluación. Solo cuentan intentos reales{exampleCount > 0 ? `; tus ${exampleCount} intentos de ejemplo no cuentan` : ''}.</p>
              </div>
              {progress.next && next ? (
                <div className="rounded-2xl border border-cyan/30 bg-cyan/10 p-4 md:w-80" data-testid="ruta-siguiente">
                  <div className="text-[11px] uppercase tracking-wider text-cyan-300">Tu siguiente paso</div>
                  <div className="mt-1 font-display text-lg font-semibold">{next.name}</div>
                  <div className="text-xs text-slate-300">Nivel {LEARNING_PATH.find((l) => l.id === progress.next!.levelId)!.number} · modo {MODE_LABEL[progress.next.mode].toLowerCase()}</div>
                  <Link to={`/app/laboratorio/${next.id}?modo=${progress.next.mode}`}><Button className="mt-3 w-full">{CTA[progress.next.mode]}</Button></Link>
                </div>
              ) : (
                <div className="rounded-2xl border border-ok/40 bg-ok/10 p-4 text-sm md:w-80">Completaste todas las técnicas de la ruta.</div>
              )}
            </div>
          </Panel>

          {progress.levels.map((lv) => {
            const isOpen = shown(lv.level.id);
            const state = lv.complete ? 'Completo' : lv.mastered > 0 || lv.steps.some((s) => s.stage > 0) ? 'En curso' : 'Pendiente';
            return (
              <section key={lv.level.id} className="glass rounded-2xl" data-testid={`nivel-${lv.level.number}`}>
                <button className="flex w-full items-center gap-4 p-4 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : lv.level.id)}>
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold ${lv.complete ? 'bg-ok text-ink' : lv.level.id === nextLevel ? 'bg-cyan text-ink' : 'bg-white/10 text-slate-200'}`}>{lv.complete ? '✓' : lv.level.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg font-semibold">{lv.level.title}</span>
                    <span className="block text-sm text-slate-300">{lv.level.goal}</span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block"><Badge tone={lv.complete ? 'ok' : state === 'En curso' ? 'gold' : 'muted'}>{state}</Badge><span className="mt-1 block font-data text-xs text-slate-400">{lv.mastered}/{lv.total} dominadas</span></span>
                  <span aria-hidden className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}>▾</span>
                </button>
                {isOpen && (
                  <ol className="divide-y divide-white/5 border-t hairline">
                    {lv.steps.map((s, i) => {
                      const p = byId.get(s.id);
                      const isNext = progress.next?.procedureId === s.id;
                      return (
                        <li key={s.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 ${isNext ? 'bg-cyan/5' : ''}`} data-testid={`paso-${s.id}`}>
                          <span className="w-6 shrink-0 text-center font-data text-xs text-slate-500">{i + 1}</span>
                          <div className="min-w-0 flex-1 basis-56">
                            <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{p?.name ?? s.id}</span>{p && <Badge tone={DIFF_TONE[p.difficulty]}>{p.difficulty}</Badge>}{p && <Badge>{p.module === 'colgajos' ? 'Colgajo' : 'Sutura'}</Badge>}{isNext && <Badge tone="cyan">Siguiente</Badge>}</div>
                            {p && <p className="mt-0.5 text-xs text-slate-400">{p.summary}</p>}
                          </div>
                          <Dots s={s} />
                          <div className="flex shrink-0 items-center gap-2">
                            <Link to={`/app/tecnicas/${s.id}`} className="inline-flex min-h-8 min-w-8 items-center justify-center px-1.5 text-xs text-cyan-300 underline">Ficha</Link>
                            <Link to={`/app/laboratorio/${s.id}?modo=${s.nextMode ?? 'practica'}`}><Button size="sm" variant={isNext ? 'primary' : 'ghost'}>{s.nextMode ? CTA[s.nextMode].replace('Empezar en modo guiado', 'Empezar').replace('Seguir en modo práctica', 'Practicar').replace('Presentar la evaluación', 'Evaluarme') : 'Repasar'}</Button></Link>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Tras guardar un intento: qué logró en la ruta y cuál es el siguiente paso. */
export function PathNext({ id, refreshKey }: { id: string; refreshKey: string }) {
  const { progress, loading } = usePathProgress(refreshKey);
  const proc = useFetch<{ procedures: ProcedureCard[] }>('/api/procedures');
  if (loading) return null;
  const here = progress.levels.flatMap((l) => l.steps).find((s) => s.id === id);
  const next = progress.next;
  const nextCard = next ? proc.data?.procedures.find((p) => p.id === next.procedureId) : null;
  return (
    <div className="rounded-xl border border-cyan/25 bg-cyan/5 p-4" data-testid="ruta-tras-guardar">
      <div className="text-[11px] uppercase tracking-wider text-cyan-300">Ruta de aprendizaje</div>
      {here && <p className="mt-1 text-sm text-slate-200">Esta técnica: <b>{STAGE_LABEL[here.stage]}</b>.{here.nextMode ? ` Para avanzar: ${MODE_LABEL[here.nextMode].toLowerCase()} con ${STAGE_MIN[here.nextMode]} o más.` : ' La dominaste: aprobaste la evaluación.'}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {here?.nextMode && <Link to={`/app/laboratorio/${id}?modo=${here.nextMode}`}><Button size="sm" variant="ghost">Seguir con esta técnica ({MODE_LABEL[here.nextMode].toLowerCase()})</Button></Link>}
        {next && nextCard && next.procedureId !== id && <Link to={`/app/laboratorio/${next.procedureId}?modo=${next.mode}`}><Button size="sm">Siguiente en la ruta: {nextCard.name}</Button></Link>}
        <Link to="/app/ruta"><Button size="sm" variant="ghost">Ver la ruta</Button></Link>
      </div>
    </div>
  );
}
