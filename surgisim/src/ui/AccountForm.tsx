'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { changePassword, recover, signIn, signUp, type FormState } from '@/app/entrar/actions';

const FORMS = {
  entrar: { action: signIn, submit: 'Entrar' },
  crear: { action: signUp, submit: 'Crear cuenta' },
  recuperar: { action: recover, submit: 'Enviar enlace' },
  clave: { action: changePassword, submit: 'Guardar contraseña' },
};
export type AccountFormKind = keyof typeof FORMS;

const field = 'mt-1 block min-h-11 w-full rounded-md border border-muted bg-panel px-3 text-base';
const link = 'font-medium text-accent underline underline-offset-4';

export function AccountForm({ kind, back = '/' }: { kind: AccountFormKind; back?: string }) {
  const { action, submit } = FORMS[kind];
  const [state, send, pending] = useActionState<FormState, FormData>(action, {});
  const to = (modo: string) => `/entrar?${new URLSearchParams({ modo, volver: back })}`;
  return (
    <>
      <form action={send} className="mt-6 space-y-4">
        <input type="hidden" name="volver" value={back} />
        {kind === 'crear' && (
          <label className="block font-medium">
            Nombre completo
            <input
              name="name"
              defaultValue={state.name}
              autoComplete="name"
              required
              maxLength={120}
              className={field}
            />
          </label>
        )}
        {kind !== 'clave' && (
          <label className="block font-medium">
            Correo
            <input
              name="email"
              defaultValue={state.email}
              type="email"
              autoComplete="email"
              required
              className={field}
            />
          </label>
        )}
        {kind !== 'recuperar' && (
          <label className="block font-medium">
            {kind === 'clave' ? 'Contraseña nueva' : 'Contraseña'}
            <input
              name="password"
              type="password"
              autoComplete={kind === 'entrar' ? 'current-password' : 'new-password'}
              required
              minLength={kind === 'entrar' ? undefined : 8}
              className={field}
            />
          </label>
        )}
        <div aria-live="polite">
          {state.error && <p className="text-danger">{state.error}</p>}
          {state.notice && <p>{state.notice}</p>}
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={pending}>
          {submit}
        </button>
      </form>
      {kind !== 'clave' && (
        <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {kind !== 'entrar' && (
            <Link href={to('entrar')} className={link}>
              Ya tengo cuenta
            </Link>
          )}
          {kind !== 'crear' && (
            <Link href={to('crear')} className={link}>
              Crear cuenta
            </Link>
          )}
          {kind === 'entrar' && (
            <Link href={to('recuperar')} className={link}>
              Olvidé mi contraseña
            </Link>
          )}
        </p>
      )}
    </>
  );
}
