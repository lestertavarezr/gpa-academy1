import { lazy, Suspense } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Mode } from '@gpa/shared';
import { Notice, Spinner } from '../components/ui';
import type { LabHeader } from '../components/labframe';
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
  const head: LabHeader = { p, ...(p.module === 'colgajos' ? { classic, setClassic: setLab } : {}) };
  return (
    <Suspense fallback={<Spinner label="Cargando el simulador…" />}>
      {p.module === 'suturas' ? <SutureLab key={p.id} id={p.id} head={head} initialMode={initialMode} initialView={initialView} />
        : classic ? <FlapLab key={p.id} id={p.id} head={head} initialMode={initialMode} initialView={initialView} />
          : <GuidedLab key={p.id} id={p.id} head={head} onClassic={() => setLab(true)} />}
    </Suspense>
  );
}
