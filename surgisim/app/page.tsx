import Link from 'next/link';
import { catalogue } from '@/src/content/catalogue';
import { procedures } from '@/src/server/procedures';
import { ReviewBadge } from '@/src/ui/ReviewBadge';

export const dynamic = 'force-dynamic';

const modes = [
  { id: 'guiado', label: 'Guiado', text: 'Con pistas en cada paso.' },
  { id: 'evaluacion', label: 'Evaluación', text: 'Sin pistas y con cronómetro.' },
  { id: 'anatomia', label: 'Anatomía', text: 'Explora las estructuras por capas.' },
];

export default function Home() {
  const ready = procedures();
  const planned = catalogue
    .map((g) => ({ ...g, items: g.items.filter((i) => !ready.has(i.id)) }))
    .filter((g) => g.items.length > 0);
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-semibold">GPA SurgiSim</h1>
      <p className="mt-2 max-w-prose text-muted">
        Simulador educativo de procedimientos quirúrgicos. No sustituye la formación supervisada.
      </p>
      <ul className="mt-8 space-y-6">
        {[...ready.values()].map((p) => (
          <li key={p.id} className="rounded-lg border border-line bg-panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold">{p.title}</h2>
                <p className="text-sm text-muted">
                  {p.specialty}, {p.phases.length} fases
                </p>
              </div>
              <ReviewBadge />
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {modes.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/simulador/${p.id}?modo=${m.id}`}
                    className="block h-full rounded-md border border-line p-3 hover:border-accent"
                    aria-label={`${p.title}: modo ${m.label}`}
                  >
                    <span className="font-medium text-accent">{m.label}</span>
                    <span className="mt-1 block text-sm text-muted">{m.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <section aria-labelledby="planned" className="mt-12">
        <h2 id="planned" className="text-xl font-semibold">
          En preparación
        </h2>
        <p className="mt-1 text-muted">Estos módulos todavía no se pueden abrir.</p>
        <div className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {planned.map((g) => (
            <div key={g.group}>
              <h3 className="font-medium">{g.group}</h3>
              <ul className="mt-2 space-y-1 text-muted">
                {g.items.map((i) => (
                  <li key={i.id}>{i.title}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
