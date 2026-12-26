import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatScore, MODE_NAME, verdict } from '@/src/scoring/format';
import { pageUser } from '@/src/server/session';
import { storage } from '@/src/server/storage';
import { AccountBar } from '@/src/ui/AccountBar';

export const metadata: Metadata = { title: 'Mis intentos | GPA SurgiSim' };
export const dynamic = 'force-dynamic';

const MODE_PARAM = { guided: 'guiado', evaluation: 'evaluacion' };

export default async function Page() {
  const user = await pageUser('/intentos');
  const attempts = user ? await storage().history(user.id) : [];
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <AccountBar user={user} />
      <h1 className="mt-6 text-3xl font-semibold">Mis intentos</h1>
      {!user?.name && (
        <p className="mt-2 max-w-prose text-muted">
          Modo local, sin cuentas: los intentos se borran al reiniciar el servidor.
        </p>
      )}
      {attempts.length === 0 ? (
        <p className="mt-8">
          Todavía no hay intentos.{' '}
          <Link href="/" className="font-medium text-accent underline underline-offset-4">
            Elige un procedimiento
          </Link>{' '}
          para empezar.
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-line rounded-lg border border-line bg-panel">
          {attempts.map((a) => {
            const open = a.status === 'in_progress';
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
                <div className="min-w-56 flex-1">
                  <h2 className="font-medium">{a.title}</h2>
                  <p className="text-sm text-muted">
                    {MODE_NAME[a.mode]}, {formatDate(a.startedAt)}
                  </p>
                </div>
                <p className="min-w-44">
                  {a.total !== null && <strong className="mr-2 tabular-nums">{formatScore(a.total)}</strong>}
                  <span className={a.status === 'failed_critical' || a.passed === false ? 'text-danger' : ''}>
                    {verdict(a)}
                  </span>
                </p>
                <Link
                  className="btn"
                  href={
                    open
                      ? `/simulador/${a.procedureId}?modo=${MODE_PARAM[a.mode]}&intento=${a.id}`
                      : `/intentos/${a.id}`
                  }
                  aria-label={`${open ? 'Continuar' : 'Ver reporte'}: ${a.title}, ${formatDate(a.startedAt)}`}
                >
                  {open ? 'Continuar' : 'Ver reporte'}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
