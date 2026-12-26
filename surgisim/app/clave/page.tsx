import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { pageUser } from '@/src/server/session';
import { AccountForm } from '@/src/ui/AccountForm';

export const metadata: Metadata = { title: 'Cambiar contraseña | GPA SurgiSim' };

export default async function Page() {
  if (!(await pageUser('/clave'))) redirect('/');
  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-3xl font-semibold">Cambiar contraseña</h1>
      <AccountForm kind="clave" />
    </main>
  );
}
