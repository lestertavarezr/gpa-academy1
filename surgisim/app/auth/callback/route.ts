import { redirect } from 'next/navigation';
import { safePath } from '@/src/server/session';
import { supabaseConfig, userClient } from '@/src/server/supabase';

/** Links in emails end here, with a code that only works in the browser that asked for them. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const config = supabaseConfig();
  const code = searchParams.get('code');
  if (config && code) {
    const { error } = await (await userClient(config)).auth.exchangeCodeForSession(code);
    if (!error) redirect(safePath(searchParams.get('volver')));
  }
  redirect('/entrar?error=enlace');
}
