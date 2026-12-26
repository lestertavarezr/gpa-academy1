import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { breakdown, noIssues, formatDate, formatScore, formatTime, MODE_NAME, verdict } from '@/src/scoring/format';
import { attemptReport } from '@/src/server/attempts';
import { pageUser } from '@/src/server/session';
import { AccountBar } from '@/src/ui/AccountBar';
import { ReviewBadge } from '@/src/ui/ReviewBadge';

export const metadata: Metadata = { title: 'Reporte | GPA SurgiSim' };

const cell = 'border-t border-line py-2 pr-2 text-left sm:pr-4';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await pageUser(`/intentos/${id}`);
  const r = user && (await attemptReport(user.id, id));
  if (!r) notFound();
  const result = verdict({ status: r.status, passed: r.score.passed });
  const bad = r.status === 'failed_critical' || r.score.passed === false;
  const detailed = r.phases.filter((p) => p.issues.length > 0);
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <AccountBar user={user} />
      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">{r.title}</h1>
          <p className="mt-1 text-muted">
            {r.owner && `${r.owner}. `}Modo {MODE_NAME[r.mode]}, {formatDate(r.startedAt)}
          </p>
        </div>
        <a href={`/intentos/${id}/pdf`} className="btn btn-primary">
          Descargar PDF
        </a>
      </div>

      <section className="mt-6 rounded-lg border border-line bg-panel p-5" aria-labelledby="result">
        <h2 id="result" className="text-lg font-semibold">
          Resultado
        </h2>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-4">
          <span className="text-5xl font-semibold tabular-nums">{formatScore(r.score.total)}</span>
          <span className="text-muted">de 100</span>
          <strong className={`text-lg ${bad ? 'text-danger' : 'text-accent'}`}>{result}</strong>
        </p>
        <p className="mt-2 text-muted">
          Tiempo: {formatTime(r.elapsedSec)} de {formatTime(r.timeLimitSec)}. Se aprueba con{' '}
          {formatScore(r.passingScore)} en modo Evaluación y sin errores críticos.
        </p>
        {!r.reviewed && (
          <p className="mt-3">
            <ReviewBadge />
          </p>
        )}
        {r.failure && (
          <div className="mt-4 border-t border-line pt-4">
            <h3 className="font-semibold text-danger">Error crítico</h3>
            <p className="mt-1 font-medium">{r.failure.consequence}</p>
            <p className="mt-1">{r.failure.rationale}</p>
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="parts">
        <h2 id="parts" className="text-lg font-semibold">
          Componentes
        </h2>
        <table className="mt-3 w-full">
          <thead className="text-sm text-muted">
            <tr>
              <th className="pr-2 pb-2 text-left sm:pr-4 font-medium">Componente</th>
              <th className="pr-2 pb-2 text-left sm:pr-4 font-medium">Peso</th>
              <th className="pb-2 text-left font-medium">Nota</th>
            </tr>
          </thead>
          <tbody>
            {breakdown(r).map((b) => (
              <tr key={b.name}>
                <th scope="row" className={`${cell} font-normal`}>
                  {b.name}
                </th>
                <td className={`${cell} tabular-nums`}>{b.weight} %</td>
                <td className={`${cell} tabular-nums`}>{b.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.score.precision === null && (
          <p className="mt-2 text-sm text-muted">
            La precisión solo se mide al arrastrar. Con teclado, su peso se reparte entre los demás componentes.
          </p>
        )}
      </section>

      <section className="mt-8" aria-labelledby="phases">
        <h2 id="phases" className="text-lg font-semibold">
          Por fase
        </h2>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="phases">
          <table className="mt-3 w-full max-sm:text-sm">
            <thead className="text-muted max-sm:text-xs sm:text-sm">
              <tr>
                {['Fase', 'Nota', 'Precisión', 'Orden', 'Decisiones'].map((h) => (
                  <th key={h} className="pr-2 pb-2 text-left sm:pr-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.phases.map((p) => (
                <tr key={p.title}>
                  <th scope="row" className={`${cell} font-normal`}>
                    {p.title}
                  </th>
                  {p.score === null ? (
                    <td className={`${cell} text-muted`} colSpan={4}>
                      No realizada
                    </td>
                  ) : (
                    [p.score, p.precision, p.order, p.decisions].map((n, i) => (
                      <td key={i} className={`${cell} tabular-nums ${i === 0 ? 'font-semibold' : ''}`}>
                        {formatScore(n)}
                      </td>
                    ))
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="review">
        <h2 id="review" className="text-lg font-semibold">
          Qué repasar
        </h2>
        {detailed.length === 0 && <p className="mt-2">{noIssues(r.status)}</p>}
        {detailed.map((p) => (
          <div key={p.title} className="mt-4">
            <h3 className="font-medium">{p.title}</h3>
            <ul className="mt-2 space-y-3">
              {p.issues.map((i, n) => (
                <li key={n} className="rounded-md border border-line bg-panel p-3">
                  {i.kind === 'order' ? (
                    <>
                      <p>
                        <strong>Fuera de orden{i.times > 1 && ` (${i.times} veces)`}:</strong> {i.did}
                      </p>
                      <p className="mt-1">Correspondía: {i.expected}</p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">{i.question}</p>
                      <p className="mt-1">Respondiste: {i.chosen}</p>
                      <p className="mt-1">Respuesta correcta: {i.correct}</p>
                      <p className="mt-1 text-muted">{i.rationale}</p>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <p className="mt-10 text-sm text-muted">
        Material educativo. No sustituye la formación supervisada ni acredita competencia clínica.
      </p>
      <Link href={`/simulador/${r.procedureId}?modo=evaluacion`} className="btn mt-4">
        Nuevo intento en Evaluación
      </Link>
    </main>
  );
}
