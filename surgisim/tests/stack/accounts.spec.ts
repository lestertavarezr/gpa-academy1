import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { parseProcedure } from '../../src/server/procedures';
import { solve } from '../solve';

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL, MAIL_URL } = process.env as Record<
  string,
  string
>;
const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const file = 'content/practice/practica-de-gestos.json';
const p = parseProcedure(readFileSync(file, 'utf8'), file);
const password = 'Clave-de-prueba-1';
let n = 0;
const address = (who: string) => `${who}-${Date.now()}-${n++}@example.test`;

async function sql(text: string, values: unknown[] = []) {
  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    return (await db.query(text, values)).rows;
  } finally {
    await db.end();
  }
}

async function account(name: string) {
  const email = address('cuenta');
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error) throw error;
  return { id: data.user.id, email };
}

async function signIn(page: Page, email: string, secret = password) {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(secret);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible();
}
const session = async (browser: Browser, email: string) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
};

/** Plays through the API with the session of the page. */
async function play(page: Page, actions = solve(p)) {
  const { attemptId } = await (
    await page.request.post('/api/attempts', { data: { procedureId: p.id, mode: 'evaluation' } })
  ).json();
  for (const [seq, action] of actions.entries()) {
    const response = await page.request.post(`/api/attempts/${attemptId}/actions`, { data: { seq, action } });
    expect(response.status(), `action ${seq}`).toBe(200);
  }
  return attemptId as string;
}

async function link(email: string): Promise<string> {
  let href = '';
  await expect(async () => {
    const { messages } = await (await fetch(`${MAIL_URL}/api/v1/search?query=to:${email}`)).json();
    const { HTML } = await (await fetch(`${MAIL_URL}/api/v1/message/${messages[0].ID}`)).json();
    href = HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    await fetch(`${MAIL_URL}/api/v1/messages`, { method: 'DELETE', body: JSON.stringify({ IDs: [messages[0].ID] }) });
  }).toPass({ timeout: 15_000 });
  return href;
}

test('sign up, confirm by email, sign out, and recover the password', async ({ page }) => {
  const email = address('nueva');
  await page.goto('/intentos');
  await expect(page).toHaveURL(/\/entrar\?volver=%2Fintentos/);
  await page.getByRole('link', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre completo').fill('Ángela Muñoz');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText(/Revisa tu correo/)).toBeVisible();

  await page.goto(await link(email));
  await expect(page).toHaveURL(/\/intentos$/);
  await expect(page.getByText('Ángela Muñoz')).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill('otra-cosa');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('El correo o la contraseña no coinciden.')).toBeVisible();
  await expect(page.getByLabel('Correo')).toHaveValue(email);

  await page.getByRole('link', { name: 'Olvidé mi contraseña' }).click();
  await expect(page.getByRole('heading', { name: 'Recuperar contraseña' })).toBeVisible();
  await page.getByLabel('Correo').fill(email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByText(/recibirás un enlace/)).toBeVisible();
  await page.goto(await link(email));
  await page.getByLabel('Contraseña nueva').fill('Otra-clave-segura-2');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByRole('heading', { name: 'GPA SurgiSim' })).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await signIn(page, email, 'Otra-clave-segura-2');
});

test('a finished attempt is stored, graded, and readable by the right people only', async ({ browser }) => {
  const [ana, beto, teacher] = await Promise.all([account('Ana'), account('Beto'), account('Docente')]);
  await sql(`update public.profiles set role = 'instructor' where id = $1`, [teacher.id]);
  const [{ id: cohort }] = await sql(`insert into public.cohorts (name, instructor_id) values ('R1', $1) returning id`, [teacher.id]);
  await sql('insert into public.cohort_members (cohort_id, user_id) values ($1, $2)', [cohort, ana.id]);

  const page = await session(browser, ana.email);
  const id = await play(page);
  const [row] = await sql(
    'select status, score, passed, (select count(*)::int from public.attempt_events where attempt_id = a.id) as events from public.attempts a where id = $1',
    [id],
  );
  expect(row).toMatchObject({ status: 'completed', passed: true, events: solve(p).length });
  await page.goto('/intentos');
  await page.getByRole('link', { name: /Ver reporte/ }).click();
  await expect(page.getByText('Aprobado', { exact: true })).toBeVisible();
  await expect(page.getByText('Pendiente de revisión clínica')).toBeVisible();
  expect((await page.request.get(`/intentos/${id}/pdf`)).status()).toBe(200);

  const other = await session(browser, beto.email);
  expect((await other.request.get(`/intentos/${id}`)).status()).toBe(404);
  expect((await other.request.get(`/intentos/${id}/pdf`)).status()).toBe(404);
  const intrusion = { data: { seq: 0, action: solve(p)[0] } };
  expect((await other.request.post(`/api/attempts/${id}/actions`, intrusion)).status()).toBe(404);

  const docente = await session(browser, teacher.email);
  await docente.goto(`/intentos/${id}`);
  await expect(docente.getByText(/^Ana\. Modo Evaluación/)).toBeVisible();
  await docente.goto('/intentos');
  await expect(docente.getByText('Todavía no hay intentos.')).toBeVisible();

  // Straight to the data API, as a student could.
  const direct = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  await direct.auth.signInWithPassword({ email: ana.email, password });
  expect((await direct.from('attempts').update({ score: 100 }).eq('id', id)).error?.code).toBe('42501');
  expect((await direct.rpc('record_action', { target: id, action_seq: 0, action: {}, acted_at: new Date() })).error?.code).toBe('42501');
  expect((await direct.from('procedure_answer_keys').select('*')).data).toEqual([]);
});

test('two tabs cannot record the same step twice', async ({ browser }) => {
  const page = await session(browser, (await account('Ana')).email);
  const { attemptId } = await (
    await page.request.post('/api/attempts', { data: { procedureId: p.id, mode: 'evaluation' } })
  ).json();
  const send = () => page.request.post(`/api/attempts/${attemptId}/actions`, { data: { seq: 0, action: solve(p)[0] } });
  const statuses = (await Promise.all([send(), send(), send()])).map((r) => r.status()).sort();
  expect(statuses).toEqual([200, 409, 409]);
});

test('without a session there is nothing to play', async ({ page, request }) => {
  await page.goto(`/simulador/${p.id}?modo=evaluacion`);
  await expect(page).toHaveURL(/\/entrar\?volver=/);
  expect((await request.post('/api/attempts', { data: { procedureId: p.id, mode: 'guided' } })).status()).toBe(401);
  await page.goto('/entrar?volver=//example.org');
  await expect(page.locator('input[name="volver"]').first()).toHaveValue('/');
});

test('a clinical approval removes the notice', async ({ browser }) => {
  const reviewer = await account('Revisora');
  await sql('update public.profiles set is_clinical_reviewer = true where id = $1', [reviewer.id]);
  const page = await session(browser, reviewer.email);
  await expect(page.getByText('Pendiente de revisión clínica')).toBeVisible();
  const [{ id }] = await sql('select current_version_id as id from public.procedures where id = $1', [p.id]);
  const direct = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  await direct.auth.signInWithPassword({ email: reviewer.email, password });
  expect((await direct.rpc('approve_version', { target: id })).error).toBeNull();
  await page.reload();
  await expect(page.getByRole('heading', { name: p.title })).toBeVisible();
  await expect(page.getByText('Pendiente de revisión clínica')).toHaveCount(0);
  await sql('delete from public.clinical_reviews where version_id = $1', [id]);
});
