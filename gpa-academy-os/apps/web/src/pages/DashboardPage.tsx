import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bar, Notice, PageHeader, Panel, Spinner, Stat, fmtScore } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useFetch } from '../lib/useFetch';
import { LIBRARY_COUNTS } from '@gpa/shared';
import { usePathProgress } from './PathPage';
import { MODE_NAME, type Analytics } from '../lib/types';

const axis = { stroke: 'var(--color-chart-axis)', fontSize: 12 };
const tip = { contentStyle: { background: 'var(--color-card)', border: '1px solid rgba(120,190,255,.25)', borderRadius: 10, color: 'var(--color-fg)' }, labelStyle: { color: 'var(--color-accent)' } };

export function DashboardPage() {
  const { user } = useAuth();
  const { data, error, loading } = useFetch<{ analytics: Analytics }>('/api/me/analytics');
  const a = data?.analytics;
  const path = usePathProgress();
  return (
    <>
      <PageHeader title={`Hola, ${user?.name.split(' ')[0] ?? ''}`} subtitle="Tu actividad en el laboratorio de simulación. Los minutos suman la duración de los intentos completados (tope de dos horas por intento); no se cronometra el tiempo con la página abierta." />
      {a?.includesExample && <Notice tone="example" title="Datos de ejemplo" className="mb-5">Parte de lo que ves son intentos de ejemplo cargados para demostrar el panel ({a.exampleAttempts} intentos). No son resultados reales de un estudiante.</Notice>}
      {loading && <Spinner />}
      {error && <Notice tone="error">{error}</Notice>}
      {a && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5 [&>:last-child]:max-lg:col-span-2">
            <Stat label="Minutos" value={a.minutes.toString().replace('.', ',')} hint="Intentos completados" />
            <Stat label="Intentos" value={a.attempts} />
            <Stat label="Puntaje medio" value={fmtScore(a.avgScore)} unit="/ 100" />
            <Stat label="Mejor puntaje" value={fmtScore(a.bestScore)} unit="/ 100" />
            <Stat label="Controles no logrados" value={a.totalErrors} hint={`${a.sequenceViolations} saltos · ${a.helpUsed} ayudas`} />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Puntaje a lo largo del tiempo" className="lg:col-span-2">
              {a.series.length < 2 ? <p className="py-10 text-center text-sm text-fg-3">Completa al menos dos intentos en el <Link className="text-accent underline" to="/app/laboratorio">laboratorio</Link> para ver tu evolución.</p> : (
                <div className="h-64" role="img" aria-label="Gráfico de puntaje por intento">
                  <ResponsiveContainer><AreaChart data={a.series.map((s, i) => ({ n: i + 1, score: s.score, name: s.procedureId }))}>
                    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-cyan)" stopOpacity={0.55} /><stop offset="100%" stopColor="var(--color-cyan)" stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid stroke="rgba(120,190,255,.12)" vertical={false} /><XAxis dataKey="n" {...axis} /><YAxis domain={[0, 100]} {...axis} />
                    <Tooltip {...tip} formatter={(v: number) => [fmtScore(v), 'Puntaje']} labelFormatter={(n) => `Intento ${n}`} />
                    <Area type="monotone" dataKey="score" stroke="var(--color-cyan)" strokeWidth={2.5} fill="url(#g)" />
                  </AreaChart></ResponsiveContainer>
                </div>
              )}
            </Panel>
            <Panel title="Habilidades a reforzar">
              {a.areasToImprove.length === 0 ? <p className="py-6 text-sm text-fg-3">Aún no hay áreas por reforzar: completa intentos para generar retroalimentación.</p> : (
                <ul className="space-y-3">{a.areasToImprove.map((x) => (
                  <li key={x.area}><div className="mb-1 flex justify-between text-sm"><span>{x.area}</span><span className="font-data text-fg-3">{x.count}×</span></div><Bar value={x.count} max={a.areasToImprove[0].count} tone="gold" label={x.area} /></li>
                ))}</ul>
              )}
            </Panel>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Puntaje medio por modo">
              <div className="h-52" role="img" aria-label="Puntaje medio por modo">
                <ResponsiveContainer><BarChart data={Object.entries(a.byMode).map(([k, v]) => ({ modo: MODE_NAME[k], score: v.avgScore ?? 0, intentos: v.attempts }))}>
                  <CartesianGrid stroke="rgba(120,190,255,.12)" vertical={false} /><XAxis dataKey="modo" {...axis} /><YAxis domain={[0, 100]} {...axis} />
                  <Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,.04)' }} /><RBar dataKey="score" name="Puntaje medio" fill="var(--color-gold)" radius={[6, 6, 0, 0]} />
                </BarChart></ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Empieza aquí">
              <div className="grid gap-3 sm:grid-cols-2">
                <Link to="/app/ruta" className="rounded-xl border border-gold/40 bg-gold/10 p-4 transition-colors hover:bg-gold/20 sm:col-span-2" data-testid="tarjeta-ruta"><div className="font-display font-semibold">Ruta de aprendizaje</div><p className="mt-1 text-sm text-fg-2">{path.progress.mastered} de {path.progress.total} técnicas dominadas · de lo más básico a lo más complejo.</p></Link>
                <Link to="/app/laboratorio" className="rounded-xl border border-cyan/30 bg-cyan/10 p-4 transition-colors hover:bg-cyan/20"><div className="font-display font-semibold">Laboratorio de simulación</div><p className="mt-1 text-sm text-fg-2">Colgajos ({a.byModule.colgajos?.attempts ?? 0} intentos) y suturas ({a.byModule.suturas?.attempts ?? 0}).</p></Link>
                <Link to="/app/tecnicas" className="rounded-xl border hairline bg-fg/5 p-4 transition-colors hover:bg-fg/10"><div className="font-display font-semibold">Biblioteca de técnicas</div><p className="mt-1 text-sm text-fg-2">{LIBRARY_COUNTS.total} fichas: {LIBRARY_COUNTS.interactive} interactivas y {LIBRARY_COUNTS.catalog} de catálogo.</p></Link>
                <Link to="/app/evaluaciones" className="rounded-xl border hairline bg-fg/5 p-4 transition-colors hover:bg-fg/10"><div className="font-display font-semibold">Evaluaciones</div><p className="mt-1 text-sm text-fg-2">Tus intentos en modo evaluación.</p></Link>
                <Link to="/app/progreso" className="rounded-xl border hairline bg-fg/5 p-4 transition-colors hover:bg-fg/10"><div className="font-display font-semibold">Mi progreso</div><p className="mt-1 text-sm text-fg-2">Historial completo de intentos.</p></Link>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
