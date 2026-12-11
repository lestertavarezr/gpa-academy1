import { lazy, Suspense } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Mode } from '@gpa/shared';
import { Notice, PageHeader, Spinner, Badge } from '../components/ui';
import { useFetch } from '../lib/useFetch';
import type { ProcedureDetail } from '../lib/types';

const FlapLab = lazy(() => import('../features/flaps/FlapLab'));
const SutureLab = lazy(() => import('../features/sutures/SutureLab'));

export default function SimulatorPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const m = sp.get('modo');
  const initialView = sp.get('vista') === 'plano' ? 'plano' : '3d';
  const initialMode: Mode = m === 'practica' || m === 'evaluacion' ? m : 'guiado';
  const { data, error, loading } = useFetch<{ procedure: ProcedureDetail }>(id ? `/api/procedures/${id}` : null);
  if (loading) return <Spinner />;
  if (error || !data) return <Notice tone="error">{error ?? 'Técnica no encontrada.'} <Link className="underline" to="/app/laboratorio">Volver al laboratorio</Link></Notice>;
  const p = data.procedure;
  if (!p.interactive) return <Notice tone="info" title="Esta técnica no tiene simulador">{p.catalogNote} <Link className="underline" to={`/app/tecnicas/${p.id}`}>Ver la ficha</Link></Notice>;
  return (
    <>
      <nav className="mb-2 text-sm text-slate-400" aria-label="Migas de pan"><Link className="inline-block py-1.5 hover:text-white" to="/app/laboratorio">Laboratorio</Link> / <span className="text-slate-200">{p.name}</span></nav>
      <PageHeader title={p.name} subtitle={<span className="flex flex-wrap items-center gap-2"><Badge>{p.module === 'colgajos' ? 'Colgajos' : 'Suturas'}</Badge><Badge tone="gold">Revisión por experto: {p.review}</Badge><Link className="inline-block py-1.5 text-cyan-300 underline" to={`/app/tecnicas/${p.id}`}>Ver ficha</Link></span>} />
      <Suspense fallback={<Spinner label="Cargando el simulador…" />}>
        {p.module === 'colgajos' ? <FlapLab key={p.id} id={p.id} initialMode={initialMode} initialView={initialView} /> : <SutureLab key={p.id} id={p.id} title={p.name} initialMode={initialMode} initialView={initialView} />}
      </Suspense>
    </>
  );
}
