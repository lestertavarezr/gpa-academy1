'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { safePath } from '@/src/server/session';
import { supabaseConfig, userClient } from '@/src/server/supabase';

export interface FormState {
  error?: string;
  notice?: string;
  /** What was typed, since the form empties itself after each try. */
  email?: string;
  name?: string;
}

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

async function client() {
  const config = supabaseConfig();
  if (!config) redirect('/');
  return userClient(config);
}

/** Where the links in emails come back to. Supabase also checks it against its own list. */
const callback = async (then: string) =>
  `${(await headers()).get('origin')}/auth/callback?volver=${encodeURIComponent(then)}`;

function explain(error: { code?: string; status?: number }): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'El correo o la contraseña no coinciden.';
    case 'email_not_confirmed':
      return 'Falta confirmar el correo. Abre el enlace que te enviamos.';
    case 'weak_password':
      return 'La contraseña es demasiado débil. Usa al menos 8 caracteres y que no sea común.';
    case 'same_password':
      return 'La contraseña nueva debe ser distinta de la anterior.';
    case 'signup_disabled':
      return 'El registro está cerrado. Pide tu cuenta a GPA Academy.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Demasiados intentos seguidos. Espera unos minutos.';
    default:
      return 'No se pudo completar. Inténtalo de nuevo.';
  }
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (
    await client()
  ).auth.signInWithPassword({ email: text(form, 'email'), password: String(form.get('password')) });
  if (error) return { error: explain(error), email: text(form, 'email') };
  redirect(safePath(form.get('volver')));
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, 'name');
  const typed = { name, email: text(form, 'email') };
  const password = String(form.get('password'));
  if (!name || name.length > 120) return { error: 'Escribe tu nombre completo.', ...typed };
  if (password.length < 8) return { error: 'La contraseña necesita al menos 8 caracteres.', ...typed };
  const back = safePath(form.get('volver'));
  const { data, error } = await (
    await client()
  ).auth.signUp({
    email: typed.email,
    password,
    options: { data: { full_name: name }, emailRedirectTo: await callback(back) },
  });
  // Saying that the account exists would tell anyone who studies here.
  if (error && error.code !== 'user_already_exists') return { error: explain(error), ...typed };
  if (data.session) redirect(back);
  return { notice: 'Revisa tu correo y abre el enlace para confirmar la cuenta.' };
}

export async function recover(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (
    await client()
  ).auth.resetPasswordForEmail(text(form, 'email'), { redirectTo: await callback('/clave') });
  if (error) return { error: explain(error) };
  return { notice: 'Si hay una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.' };
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get('password'));
  if (password.length < 8) return { error: 'La contraseña necesita al menos 8 caracteres.' };
  const { error } = await (await client()).auth.updateUser({ password });
  if (error) return { error: explain(error) };
  redirect('/');
}

export async function signOut() {
  await (await client()).auth.signOut({ scope: 'local' });
  redirect('/entrar');
}
