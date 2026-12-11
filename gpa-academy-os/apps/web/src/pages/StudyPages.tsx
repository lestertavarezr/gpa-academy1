import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bar, Badge, Button, inputCls, Notice, PageHeader, Panel, Spinner, Tabs, fmtDate, fmtScore } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useFetch } from '../lib/useFetch';
import { MODE_NAME, MODULE_NAME, type AttemptDto, type ProcedureCard, type ProcedureDetail } from '../lib/types';

const DIFF_TONE = { básica: 'ok', intermedia: 'gold', avanzada: 'cyan' } as const;

function Card({ p, to }: { p: ProcedureCard; to: string }) {
  return (
    <Link to={to} className="glass group flex flex-col gap-2 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-cyan/40" data-testid="tarjeta-tecnica">
      <div className="flex items-start justify-between gap-2"><h3 className="font-display text-base font-semibold leading-snug group-hover:text-cyan-300">{p.name}</h3>{p.interactive ? <Badge tone="cyan">Interactiva</Badge> : <Badge tone="muted">Solo catálogo</Badge>}</div>
      <div className="text-xs text-slate-400">{p.kind}</div>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
        <Badge>{MODULE_NAME[p.module]}</Badge><Badge tone={DIFF_TONE[p.difficulty]}>{p.difficulty}</Badge><Badge tone="muted">{p.region}</Badge>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-400"><span className="truncate">{p.specialty}</span><Badge tone="gold">Revisión: {p.review}</Badge></div>
    </Link>
  );
}

const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'es'));

export function LibraryPage() {
  const { data, error, loading } = useFetch<{ notice: string; procedures: ProcedureCard[] }>('/api/procedures');
  const [q, setQ] = useState('');
  const [f, setF] = useState({ specialty: '', region: '', difficulty: '', kind: '', format: '' });
  const all = data?.procedures ?? [];
  const list = useMemo(() => all.filter((p) =>
    p.name.toLowerCase().includes(q.trim().toLowerCase()) &&
    (!f.specialty || p.specialty === f.specialty) && (!f.region || p.region === f.region) && (!f.difficulty || p.difficulty === f.difficulty) &&
    (!f.kind || p.kind === f.kind) && (!f.format || (f.format === 'interactivo') === p.interactive)), [all, q, f]);
  const sel = (key: keyof typeof f, label: string, opts: string[]) => (
    <select aria-label={label} className={inputCls} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}: todas</option>{opts.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
  return (
    <>
      <PageHeader title="Biblioteca de técnicas" subtitle={`${all.length} técnicas de colgajos y suturas. Las interactivas abren un laboratorio; las de catálogo no tienen simulador y lo explican.`} />
      {data && <Notice tone="warn" className="mb-5">{data.notice}</Notice>}
      <div className="glass mb-5 grid gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-6">
        <input aria-label="Buscar por nombre" className={`${inputCls} lg:col-span-1`} placeholder="Buscar por nombre…" value={q} onChange={(e) => setQ(e.target.value)} />
        {sel('specialty', 'Especialidad', uniq(all.map((p) => p.specialty)))}
        {sel('region', 'Región', uniq(all.map((p) => p.region)))}
        {sel('difficulty', 'Dificultad', ['básica', 'intermedia', 'avanzada'])}
        {sel('kind', 'Tipo', uniq(all.map((p) => p.kind)))}
        <select aria-label="Formato" className={inputCls} value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
          <option value="">Formato: todos</option><option value="interactivo">Interactivo</option><option value="catalogo">Solo catálogo</option>
        </select>
      </div>
      {loading && <Spinner />}
      {error && <Notice tone="error">{error}</Notice>}
      <p className="mb-3 text-sm text-slate-400" aria-live="polite" data-testid="conteo">{list.length} de {all.length} técnicas</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((p) => <Card key={p.id} p={p} to={`/app/tecnicas/${p.id}`} />)}</div>
      {!loading && list.length === 0 && <p className="py-10 text-center text-slate-400">Ninguna técnica coincide con los filtros.</p>}
    </>
  );
}

export function TechniquePage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, error, loading } = useFetch<{ notice: string; procedure: ProcedureDetail }>(`/api/procedures/${id}`);
  if (loading) return <Spinner />;
  if (error || !data) return <Notice tone="error">{error ?? 'Técnica no encontrada.'} <Link className="underline" to="/app/tecnicas">Volver a la biblioteca</Link></Notice>;
  const p = data.procedure;
  return (
    <>
      <nav className="mb-3 text-sm text-slate-400" aria-label="Migas de pan"><Link className="inline-block py-1.5 hover:text-white" to="/app/tecnicas">Biblioteca</Link> / <span className="text-slate-200">{p.name}</span></nav>
      <PageHeader title={p.name} subtitle={p.kind}
        actions={p.interactive ? <Button onClick={() => nav(`/app/laboratorio/${p.id}`)}>Abrir en el laboratorio</Button> : <Badge tone="muted">Solo catálogo · no interactiva</Badge>} />
      <div className="mb-5 flex flex-wrap gap-2"><Badge>{MODULE_NAME[p.module]}</Badge><Badge tone={DIFF_TONE[p.difficulty]}>{p.difficulty}</Badge><Badge tone="muted">{p.region}</Badge><Badge tone="muted">{p.specialty}</Badge><Badge tone="gold">Revisión por experto: {p.review}</Badge></div>
      {!p.interactive && <Notice tone="info" title="Esta técnica no tiene simulador" className="mb-5">{p.catalogNote}</Notice>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Descripción"><p className="leading-relaxed text-slate-200">{p.description}</p></Panel>
          <Panel title={p.interactive ? 'Pasos en el laboratorio' : 'Pasos'}><ol className="list-decimal space-y-2 pl-5 text-slate-200">{p.steps.map((s) => <li key={s}>{s}</li>)}</ol></Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Notas sobre los límites de la simulación"><ul className="list-disc space-y-2 pl-5 text-sm text-slate-200">{p.notes.map((n) => <li key={n}>{n}</li>)}</ul></Panel>
          <Panel title="Referencias"><ul className="space-y-2 text-sm text-slate-300">{p.references.map((r) => <li key={r}>{r}</li>)}</ul></Panel>
          <Notice tone="warn" title="Limitaciones educativas">{data.notice}</Notice>
        </div>
      </div>
    </>
  );
}

export function LaboratoryPage() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('modulo') === 'suturas' ? 'suturas' : 'colgajos') as 'colgajos' | 'suturas';
  const { data, error, loading } = useFetch<{ procedures: ProcedureCard[] }>('/api/procedures');
  const [q, setQ] = useState('');
  const list = (data?.procedures ?? []).filter((p) => p.interactive && p.module === tab && p.name.toLowerCase().includes(q.toLowerCase()));
  const total = (m: string) => (data?.procedures ?? []).filter((p) => p.interactive && p.module === m).length;
  return (
    <>
      <PageHeader title="Laboratorio de simulación" subtitle="Dos laboratorios con tres modos cada uno: guiado, práctica y evaluación. El puntaje oficial siempre lo calcula el servidor." />
      <Notice tone="warn" className="mb-5" title="Comportamiento simulado">El laboratorio compara tus marcas con una construcción geométrica sobre una figura de práctica. No reproduce la biomecánica real del tejido y los milímetros no son medidas clínicas.</Notice>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs label="Módulo" value={tab} onChange={(v) => setSp({ modulo: v })} items={[{ id: 'colgajos', label: 'Colgajos', badge: String(total('colgajos')) }, { id: 'suturas', label: 'Suturas', badge: String(total('suturas')) }]} />
        <input aria-label="Buscar técnica" className={`${inputCls} max-w-xs`} placeholder="Buscar técnica…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {loading && <Spinner />}{error && <Notice tone="error">{error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((p) => <Card key={p.id} p={p} to={`/app/laboratorio/${p.id}`} />)}</div>
    </>
  );
}

function AttemptTable({ rows }: { rows: AttemptDto[] }) {
  const { data } = useFetch<{ procedures: ProcedureCard[] }>('/api/procedures');
  const name = (id: string) => data?.procedures.find((p) => p.id === id)?.name ?? id;
  const [open, setOpen] = useState<string | null>(null);
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-slate-400">Todavía no hay intentos. Empieza en el <Link to="/app/laboratorio" className="text-cyan-300 underline">laboratorio</Link>.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-slate-400"><tr><th className="p-2">Técnica</th><th className="p-2">Modo</th><th className="p-2">Fecha</th><th className="p-2 text-right">Puntaje</th><th className="p-2 text-right">Pasos</th><th className="p-2 text-right">Saltos</th><th className="p-2" /></tr></thead>
        <tbody>
          {rows.map((a) => (
            <Fragment key={a.id}>
              <tr className="border-t hairline">
                <td className="p-2 font-medium">{name(a.procedureId)} {a.isExample && <Badge tone="gold">Ejemplo</Badge>}</td><td className="p-2">{MODE_NAME[a.mode]}</td><td className="p-2 text-slate-300">{fmtDate(a.startedAt)}</td>
                <td className="p-2 text-right font-data text-white">{a.status === 'completado' ? fmtScore(a.score) : 'En curso'}</td>
                <td className="p-2 text-right font-data">{a.stepsCompleted ?? '—'}/{a.stepsTotal ?? '—'}</td><td className="p-2 text-right font-data">{a.sequenceViolations ?? '—'}</td>
                <td className="p-2 text-right">{a.status === 'completado' && <Button variant="ghost" size="sm" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id}>{open === a.id ? 'Ocultar' : 'Detalle'}</Button>}</td>
              </tr>
              {open === a.id && (
                <tr className="bg-black/20"><td colSpan={7} className="p-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">Retroalimentación</h4><ul className="list-disc space-y-1 pl-5 text-slate-200">{a.feedback.map((f) => <li key={f}>{f}</li>)}</ul></div>
                    <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gold-300">Áreas a reforzar</h4>{a.areasToImprove.length ? <ul className="flex flex-wrap gap-1.5">{a.areasToImprove.map((x) => <li key={x}><Badge tone="gold">{x}</Badge></li>)}</ul> : <p className="text-slate-400">Ninguna.</p>}
                      <div className="mt-3 text-xs text-slate-400">Precisión {fmtScore(a.accuracy)} % · Cierre {fmtScore(a.closure)} % · Ayudas {a.helpUsed}</div></div>
                  </div>
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EvaluationsPage() {
  const { data, error, loading } = useFetch<{ attempts: AttemptDto[] }>('/api/attempts?mode=evaluacion');
  const rows = data?.attempts ?? [];
  const done = rows.filter((r) => r.status === 'completado');
  return (
    <>
      <PageHeader title="Evaluaciones" subtitle="Intentos en modo evaluación: solo consigna, sin pistas ni referencia hasta guardar. Un diseño idéntico obtiene el mismo número en cualquier modo; el modo cambia la asistencia, no la fórmula." />
      {done.some((r) => r.isExample) && <Notice tone="example" title="Datos de ejemplo" className="mb-5">Algunos intentos son de ejemplo y se marcan como tales.</Notice>}
      {loading && <Spinner />}{error && <Notice tone="error">{error}</Notice>}
      {done.length > 0 && <div className="mb-5 grid gap-4 sm:grid-cols-3"><Panel title="Evaluaciones"><div className="font-display text-3xl font-data">{done.length}</div></Panel><Panel title="Media"><div className="font-display text-3xl font-data">{fmtScore(done.reduce((s, r) => s + (r.score ?? 0), 0) / done.length)}</div><Bar value={done.reduce((s, r) => s + (r.score ?? 0), 0) / done.length} label="Media de evaluaciones" /></Panel><Panel title="Mejor"><div className="font-display text-3xl font-data">{fmtScore(Math.max(...done.map((r) => r.score ?? 0)))}</div></Panel></div>}
      <Panel pad={false}><AttemptTable rows={rows} /></Panel>
    </>
  );
}

export function ProgressPage() {
  const { data, error, loading } = useFetch<{ attempts: AttemptDto[] }>('/api/attempts');
  return (
    <>
      <PageHeader title="Mi progreso" subtitle="Historial de todos tus intentos, del más reciente al más antiguo." />
      {loading && <Spinner />}{error && <Notice tone="error">{error}</Notice>}
      {data?.attempts.some((a) => a.isExample) && <Notice tone="example" title="Datos de ejemplo" className="mb-5">Los intentos marcados como "Ejemplo" son datos de demostración.</Notice>}
      <Panel pad={false}><AttemptTable rows={data?.attempts ?? []} /></Panel>
    </>
  );
}

interface StudentRow { id: string; name: string; email: string; isExample: boolean; attempts: number; minutes: number; avgScore: number | null; bestScore: number | null; areasToImprove: { area: string; count: number }[]; lastActivity: string | null }
export function CohortPage() {
  const { user } = useAuth();
  const staff = user?.role === 'instructor' || user?.role === 'admin';
  const { data, error, loading } = useFetch<{ students: StudentRow[] }>(staff ? '/api/instructor/students' : null);
  if (!staff) return <Notice tone="error">Esta vista es solo para instructores y administración.</Notice>;
  const rows = data?.students ?? [];
  return (
    <>
      <PageHeader title="Cohorte" subtitle="Vista de estudiantes para instructores y administración." />
      {rows.some((r) => r.isExample) && <Notice tone="example" title="Datos de ejemplo" className="mb-5">Los estudiantes marcados como "Ejemplo" y sus intentos son de demostración, no personas reales.</Notice>}
      {loading && <Spinner />}{error && <Notice tone="error">{error}</Notice>}
      <Panel pad={false}>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-slate-400"><tr><th className="p-3">Estudiante</th><th className="p-3 text-right">Intentos</th><th className="p-3 text-right">Minutos</th><th className="p-3 text-right">Media</th><th className="p-3 text-right">Mejor</th><th className="p-3">A reforzar</th><th className="p-3">Última actividad</th></tr></thead>
          <tbody>{rows.map((s) => (
            <tr key={s.id} className="border-t hairline"><td className="p-3"><div className="font-medium">{s.name} {s.isExample && <Badge tone="gold">Ejemplo</Badge>}</div><div className="text-xs text-slate-400">{s.email}</div></td>
              <td className="p-3 text-right font-data">{s.attempts}</td><td className="p-3 text-right font-data">{String(s.minutes).replace('.', ',')}</td><td className="p-3 text-right font-data text-white">{fmtScore(s.avgScore)}</td><td className="p-3 text-right font-data">{fmtScore(s.bestScore)}</td>
              <td className="p-3"><div className="flex flex-wrap gap-1">{s.areasToImprove.map((x) => <Badge key={x.area} tone="gold">{x.area}</Badge>)}</div></td><td className="p-3 text-slate-300">{fmtDate(s.lastActivity)}</td></tr>
          ))}</tbody>
        </table></div>
      </Panel>
    </>
  );
}

export function UnderDevelopmentPage({ title, what, covers }: { title: string; what: string; covers?: string }) {
  return (
    <>
      <PageHeader title={title} subtitle="Esta sección está en desarrollo." />
      <Panel>
        <div className="flex flex-col items-start gap-4 py-4">
          <Badge tone="gold">En desarrollo</Badge>
          <p className="max-w-2xl text-slate-200">{what}</p>
          {covers && <p className="max-w-2xl text-sm text-slate-400">{covers}</p>}
          <p className="text-sm text-slate-400">Nada de lo que ves aquí está disponible todavía: no hay datos ni funciones simuladas.</p>
          <div className="flex gap-3"><Link to="/app/tecnicas"><Button variant="ghost">Ir a la biblioteca</Button></Link><Link to="/app/laboratorio"><Button>Ir al laboratorio</Button></Link></div>
        </div>
      </Panel>
    </>
  );
}
