import { notFound } from 'next/navigation';
import { splitProcedure } from '@/src/content/publish';
import { procedures } from '@/src/server/procedures';
import { Simulator } from '@/src/ui/Simulator';

const modes = { guiado: 'guided', evaluacion: 'evaluation', anatomia: 'anatomy' } as const;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modo?: string | string[] }>;
}) {
  const p = procedures().get((await params).id);
  const { modo } = await searchParams;
  const mode = modes[modo as keyof typeof modes] ?? 'guided';
  if (!p) notFound();
  return <Simulator key={mode} definition={splitProcedure(p).definition} mode={mode} />;
}
