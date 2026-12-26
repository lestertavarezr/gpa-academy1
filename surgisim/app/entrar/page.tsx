import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentUser, safePath } from '@/src/server/session';
import { supabaseConfig } from '@/src/server/supabase';
import { AccountForm } from '@/src/ui/AccountForm';

export const metadata: Metadata = { title: 'Entrar | GPA SurgiSim' };

const titles = { entrar: 'Entrar', crear: 'Crear cuenta', recuperar: 'Recuperar contraseña' };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const { modo, volver, error } = await searchParams;
  const back = safePath(volver);
  if (!supabaseConfig() || (await currentUser())) redirect(back);
  const kind = modo === 'crear' || modo === 'recuperar' ? modo : 'entrar';
  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <p className="font-medium text-accent">GPA SurgiSim</p>
      <h1 className="mt-1 text-3xl font-semibold">{titles[kind]}</h1>
      {error && (
        <p className="mt-4 text-danger" role="alert">
          El enlace ya no sirve o se abrió en otro navegador. Entra con tu contraseña o pide un enlace nuevo.
        </p>
      )}
      <AccountForm key={kind} kind={kind} back={back} />
    </main>
  );
}
