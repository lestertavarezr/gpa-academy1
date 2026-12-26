import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

const user = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
const [ana, beto, teacher, otherTeacher, admin] = [1, 2, 3, 4, 5].map(user);
const cohort = '10000000-0000-0000-0000-000000000001';
const published = '20000000-0000-0000-0000-000000000001';
const draft = '20000000-0000-0000-0000-000000000002';
const attemptAna = '30000000-0000-0000-0000-000000000001';
const attemptBeto = '30000000-0000-0000-0000-000000000002';

/** Runs one statement as a signed-in user (or anonymous) and rolls it back. */
async function as(uid: string | null, sql: string, params: unknown[] = []) {
  await db.query('begin');
  try {
    await db.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    return await db.query(sql, params);
  } finally {
    await db.query('rollback');
  }
}
const ids = async (uid: string, sql: string) => (await as(uid, sql)).rows.map((r) => r.id).sort();

beforeAll(async () => {
  await db.connect();
  await db.query(readFileSync('tests/db/supabase-shim.sql', 'utf8'));
  for (const file of readdirSync('supabase/migrations').sort()) {
    await db.query(readFileSync(`supabase/migrations/${file}`, 'utf8'));
  }

  for (const id of [ana, beto, teacher, otherTeacher, admin]) {
    await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"full_name":"x","role":"admin"}')`, [id]);
  }
  await db.query(`update public.profiles set role = 'instructor' where id in ($1, $2)`, [teacher, otherTeacher]);
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await db.query(`insert into public.cohorts (id, name, instructor_id) values ($1, 'R1', $2)`, [cohort, teacher]);
  await db.query(`insert into public.cohort_members (cohort_id, user_id) values ($1, $2)`, [cohort, ana]);

  await db.query(`insert into public.procedures (id, title, specialty) values ('demo', 'Demo', 'Pruebas')`);
  await db.query(
    `insert into public.procedure_versions (id, procedure_id, version, status, definition)
     values ($1, 'demo', 1, 'published', '{}'), ($2, 'demo', 2, 'draft', '{}')`,
    [published, draft],
  );
  await db.query(`insert into public.procedure_answer_keys values ($1, '{"secret":true}')`, [published]);
  await db.query(`update public.procedures set current_version_id = $1 where id = 'demo'`, [published]);

  await db.query(
    `insert into public.attempts (id, user_id, procedure_id, version_id, mode, status, score, breakdown, passed, finished_at)
     values ($1, $2, 'demo', $5, 'evaluation', 'completed', 90, '{}', true, now()),
            ($3, $4, 'demo', $5, 'guided', 'in_progress', null, null, null, null)`,
    [attemptAna, ana, attemptBeto, beto, published],
  );
  await db.query(`insert into public.attempt_events (attempt_id, seq, type) values ($1, 0, 'start'), ($2, 0, 'start')`, [
    attemptAna,
    attemptBeto,
  ]);
});

afterAll(() => db.end());

describe('visibility of results', () => {
  const attempts = 'select id from public.attempts';
  const events = 'select attempt_id as id from public.attempt_events';

  it.each([
    ['a student sees only their own', ana, [attemptAna]],
    ['another student too', beto, [attemptBeto]],
    ["an instructor sees their cohort's", teacher, [attemptAna]],
    ['an instructor of nothing sees none', otherTeacher, []],
    ['an admin sees all', admin, [attemptAna, attemptBeto]],
  ])('%s', async (_name, uid, expected) => {
    expect(await ids(uid, attempts)).toEqual(expected);
    expect(await ids(uid, events)).toEqual(expected);
  });

  it('gives anonymous visitors nothing', async () => {
    await expect(as(null, attempts)).rejects.toThrow(/permission denied/);
  });
});

describe('a student cannot cheat', () => {
  it.each([
    ['change a score', `update public.attempts set score = 100`],
    ['create an attempt', `insert into public.attempts (user_id, procedure_id, version_id, mode) values (auth.uid(), 'demo', '${published}', 'evaluation')`],
    ['forge an event', `insert into public.attempt_events (attempt_id, seq, type) values ('${attemptAna}', 1, 'x')`],
    ['issue a certificate', `insert into public.certificates (attempt_id) values ('${attemptAna}')`],
    ['promote themselves', `update public.profiles set role = 'admin'`],
    ['make themselves a reviewer', `update public.profiles set is_clinical_reviewer = true`],
  ])('%s', async (_name, sql) => {
    await expect(as(ana, sql)).rejects.toThrow(/permission denied/);
  });

  it('read the answer key', async () => {
    expect((await as(ana, 'select * from public.procedure_answer_keys')).rowCount).toBe(0);
    expect((await as(teacher, 'select * from public.procedure_answer_keys')).rowCount).toBe(0);
  });

  it('see drafts', async () => {
    expect(await ids(ana, 'select id from public.procedure_versions')).toEqual([published]);
  });

  it('change roles through the function', async () => {
    await expect(as(ana, `select public.set_user_role(auth.uid(), 'admin', true)`)).rejects.toThrow(/admin only/);
  });

  it('become admin through signup metadata', async () => {
    const { rows } = await db.query('select role from public.profiles where id = $1', [ana]);
    expect(rows[0].role).toBe('student');
  });
});

describe('cohorts', () => {
  it('lets a student join only with the right code', async () => {
    const { rows } = await db.query('select code from public.cohort_join_codes where cohort_id = $1', [cohort]);
    expect((await as(beto, 'select public.join_cohort($1) as id', [rows[0].code])).rows[0].id).toBe(cohort);
    await expect(as(beto, `select public.join_cohort('nope')`)).rejects.toThrow(/invalid code/);
  });

  it('hides join codes from members', async () => {
    expect((await as(ana, 'select * from public.cohort_join_codes')).rowCount).toBe(0);
    expect((await as(teacher, 'select * from public.cohort_join_codes')).rowCount).toBe(1);
  });

  it('does not let an instructor enrol someone to read their results', async () => {
    await expect(as(teacher, `insert into public.cohort_members values ('${cohort}', '${beto}')`)).rejects.toThrow(/row-level security/);
  });

  it('does not let a student open a cohort', async () => {
    await expect(as(ana, `insert into public.cohorts (name, instructor_id) values ('x', auth.uid())`)).rejects.toThrow(/row-level security/);
  });

  it('lets an instructor create one, with its code', async () => {
    const result = await as(
      teacher,
      `insert into public.cohorts (name, instructor_id) values ('R2', auth.uid()) returning id`,
    );
    expect(result.rowCount).toBe(1);
  });
});

describe('content integrity', () => {
  it('freezes published versions and their keys', async () => {
    await expect(db.query(`update public.procedure_versions set definition = '{"a":1}' where id = $1`, [published])).rejects.toThrow(/immutable/);
    await expect(db.query(`update public.procedure_answer_keys set answer_key = '{}'`)).rejects.toThrow(/immutable/);
    await expect(db.query(`delete from public.procedure_versions where id = $1`, [published])).rejects.toThrow(/cannot be deleted/);
  });

  it('only certifies clinically approved versions', async () => {
    const certify = () => db.query('insert into public.certificates (attempt_id) values ($1)', [attemptAna]);
    await expect(certify()).rejects.toThrow(/not eligible/);

    await expect(as(admin, `select public.approve_version('${published}')`)).rejects.toThrow(/reviewers only/);
    await db.query('update public.profiles set is_clinical_reviewer = true where id = $1', [admin]);
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [admin]);
    await db.query('select public.approve_version($1)', [published]);
    await expect(certify()).resolves.toBeTruthy();
  });
});

describe('server functions', () => {
  const record = (seq: number, status: string | null = null) =>
    db.query(
      `select public.record_action($1, $2, '{"type":"decide"}', now(), $3::public.attempt_status, $4::jsonb) as ok`,
      [attemptBeto, seq, status, status && '{"total":81.5,"passed":null}'],
    );

  it('are closed to users', async () => {
    for (const uid of [ana, admin]) {
      await expect(as(uid, `select public.record_action('${attemptBeto}', 1, '{}', now())`)).rejects.toThrow(/permission denied/);
      await expect(as(uid, `select public.publish_procedure('{}', '{}')`)).rejects.toThrow(/permission denied/);
    }
  });

  it('record each action once, and nothing after the end', async () => {
    expect((await record(0)).rows[0].ok).toBe(false);
    expect((await record(2)).rows[0].ok).toBe(false);
    expect((await record(1)).rows[0].ok).toBe(true);
    expect((await record(1)).rows[0].ok).toBe(false);
    expect((await record(2, 'completed')).rows[0].ok).toBe(true);
    expect((await record(3)).rows[0].ok).toBe(false);
    const { rows } = await db.query('select status, score, passed, finished_at from public.attempts where id = $1', [attemptBeto]);
    expect(rows[0]).toMatchObject({ status: 'completed', score: '81.50', passed: null, finished_at: expect.any(Date) });
  });

  it('do not finish an attempt without its score', async () => {
    await expect(db.query(`update public.attempts set breakdown = null where id = $1`, [attemptAna])).rejects.toThrow(/have_a_score/);
  });

  it('publish a new version only when something changed', async () => {
    const publish = async (key: string) =>
      (await db.query(`select public.publish_procedure('{"id":"nuevo","title":"N","specialty":"E"}', $1) as id`, [key])).rows[0].id;
    const first = await publish('{"a":1}');
    expect(await publish('{"a":1}')).toBe(first);
    const second = await publish('{"a":2}');
    const { rows } = await db.query(
      `select id, version, status from public.procedure_versions where procedure_id = 'nuevo' order by version`,
    );
    expect(rows).toEqual([
      { id: first, version: 1, status: 'archived' },
      { id: second, version: 2, status: 'published' },
    ]);
  });
});

describe('models bucket', () => {
  const upload = `insert into storage.objects (bucket_id, name) values ('models', 'a.glb')`;

  it('accepts uploads from admins only', async () => {
    await expect(as(ana, upload)).rejects.toThrow(/row-level security/);
    await expect(as(admin, upload)).resolves.toBeTruthy();
  });
});
