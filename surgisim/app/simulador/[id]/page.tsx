import { notFound, redirect } from 'next/navigation';
import { splitProcedure } from '@/src/content/publish';
import { resumeAttempt } from '@/src/server/attempts';
import { pageUser } from '@/src/server/session';
import { storage } from '@/src/server/storage';
import { Simulator } from '@/src/ui/Simulator';

const modes = { guiado: 'guided', evaluacion: 'evaluation', anatomia: 'anatomy' } as const;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modo?: string | string[]; intento?: string | string[] }>;
}) {
  const { id } = await params;
  const { modo, intento } = await searchParams;
  const mode = modes[modo as keyof typeof modes] ?? 'guided';
  const query = new URLSearchParams({
    ...(modo && { modo: String(modo) }),
    ...(intento && { intento: String(intento) }),
  });
  const user = await pageUser(`/simulador/${id}?${query}`);

  // An attempt goes on with the version it began with, even if a newer one was published.
  if (typeof intento === 'string' && mode !== 'anatomy' && user) {
    const saved = await resumeAttempt(user.id, intento);
    if (saved && saved.definition.id === id) {
      if (saved.view.status !== 'in_progress') redirect(`/intentos/${intento}`);
      const { attemptId, view, definition, reviewed } = saved;
      return (
        <Simulator
          key={attemptId}
          definition={definition}
          mode={view.mode}
          reviewed={reviewed}
          resume={{ attemptId, view }}
        />
      );
    }
  }
  const version = await storage().current(id);
  if (!version) notFound();
  return (
    <Simulator
      key={mode}
      definition={splitProcedure(version.procedure).definition}
      mode={mode}
      reviewed={version.reviewed}
    />
  );
}
