import { lazy, Suspense } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Mode } from '@gpa/shared';
import { Notice, PageHeader, Spinner, Badge } from '../components/ui';
import { useFetch } from '../lib/useFetch';
import type { ProcedureDetail } from '../lib/types';

const FlapLab = lazy(() => import('../features/flaps/FlapLab'));
const GuidedLab = lazy(() => import('../features/guided/GuidedLab'));
const SutureLab = lazy(() => import('../features/sutures/SutureLab'));

export default function SimulatorPage() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const m = sp.get('modo');
  const initialView = sp.get('vista') === 'plano' ? 'plano' : '3d';
  // Los colgajos abren en la práctica guiada; `?lab=clasico` (o `?vista=plano`) abre el laboratorio clásico con puntaje.
  const classic = sp.get('lab') === 'clasico' || sp.get('vista') === 'plano';
  const setLab = (c: boolean) => setSp((q) => { const n = new URLSearchParams(q); if (c) n.set('lab', 'clasico'); else { n.delete('lab'); n.delete('vista'); } return n; }, { replace: true });
  const initialMode: Mode = m === 'practica' || m === 'evaluacion' ? m : 'guiado';
  const { data, error, loading } = useFetch<{ procedure: ProcedureDetail }>(id ? `/api/procedures/${id}` : null);
  if (loading) return <Spinner />;
  if (error || !data) return <Notice tone="error">{error ?? 'Técnica no encontrada.'} <Link className="underline" to="/app/laboratorio">Volver al laboratorio</Link></Notice>;
  const p = data.procedure;
  if (!p.interactive) return <Notice tone="info" title="Esta técnica no tiene simulador">{p.catalogNote} <Link className="underline" to={`/app/tecnicas/${p.id}`}>Ver la ficha</Link></Notice>;
  return (
    <>
      <nav className="mb-2 text-sm text-slate-400" aria-label="Migas de pan"><Link className="inline-block py-1.5 hover:text-white" to="/app/laboratorio">Laboratorio</Link> / <span className="text-slate-200">{p.name}</span></nav>
      <PageHeader title={p.name} subtitle={<span className="flex flex-wrap items-center gap-2"><Badge>{p.module === 'colgajos' ? 'Colgajos' : 'Suturas'}</Badge><span title="Material de práctica educativa supervisada. Los parámetros están en revisión por el Dr. Lester Tavarez."><Badge tone="gold">Rev. experto: {p.revisionExperto}</Badge></span><Link className="inline-block py-1.5 text-cyan-300 underline" to={`/app/tecnicas/${p.id}`}>Ver ficha</Link></span>} />
      {p.module === 'colgajos' && (
        <div className="mb-3 inline-flex overflow-hidden rounded-lg border hairline text-sm" role="group" aria-label="Tipo de laboratorio">
          <button className={`px-3.5 py-1.5 ${!classic ? 'bg-cyan text-ink font-medium' : 'text-slate-300 hover:bg-white/5'}`} aria-pressed={!classic} onClick={() => setLab(false)} data-testid="lab-guiado">Práctica guiada</button>
          <button className={`px-3.5 py-1.5 ${classic ? 'bg-cyan text-ink font-medium' : 'text-slate-300 hover:bg-white/5'}`} aria-pressed={classic} onClick={() => setLab(true)} data-testid="lab-clasico">Laboratorio clásico · con puntaje</button>
        </div>
      )}
      <Suspense fallback={<Spinner label="Cargando el simulador…" />}>
        {p.module === 'colgajos' ? (classic ? <FlapLab key={p.id} id={p.id} initialMode={initialMode} initialView={initialView} /> : <GuidedLab key={p.id} id={p.id} onClassic={() => setLab(true)} />) : <SutureLab key={p.id} id={p.id} title={p.name} initialMode={initialMode} initialView={initialView} />}
      </Suspense>
    </>
  );
}
