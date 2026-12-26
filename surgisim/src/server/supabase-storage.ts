import type { SupabaseClient } from '@supabase/supabase-js';
import type { Action, Mode, Status } from '../engine/engine';
import type { Score } from '../scoring/score';
import { checkProcedure } from './procedures';
import type { CatalogueEntry, Storage, StoredAttempt, Version } from './storage';
import { serviceClient, userClient, type SupabaseConfig } from './supabase';

/** Published versions never change, so their answers are kept in memory. The approval is not: it comes later. */
const contents = new Map<string, Version['procedure']>();

const ATTEMPT =
  'id, user_id, version_id, mode, started_at, finished_at, breakdown, attempt_events (seq, payload, occurred_at)';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface AttemptRow {
  id: string;
  user_id: string;
  version_id: string;
  mode: Mode;
  started_at: string;
  finished_at: string | null;
  breakdown: Score | null;
  attempt_events: { seq: number; payload: Action; occurred_at: string }[];
}

function ok<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(`Supabase: ${error.message}`);
  return data;
}

const toAttempt = (row: AttemptRow): StoredAttempt => ({
  id: row.id,
  userId: row.user_id,
  versionId: row.version_id,
  mode: row.mode,
  startedAt: Date.parse(row.started_at),
  finishedAt: row.finished_at ? Date.parse(row.finished_at) : null,
  score: row.breakdown,
  events: row.attempt_events.map((e) => ({ action: e.payload, at: Date.parse(e.occurred_at) })),
});

async function readAttempt(client: SupabaseClient, id: string): Promise<StoredAttempt | null> {
  if (!UUID.test(id)) return null;
  const row = ok(
    await client
      .from('attempts')
      .select(ATTEMPT)
      .eq('id', id)
      .order('seq', { referencedTable: 'attempt_events' })
      .maybeSingle<AttemptRow>(),
  );
  return row && toAttempt(row);
}

export function supabaseStorage(config: SupabaseConfig): Storage {
  const service = serviceClient(config);

  const version = async (id: string): Promise<Version | null> => {
    const [key, review] = await Promise.all([
      contents.has(id)
        ? null
        : service.from('procedure_answer_keys').select('answer_key').eq('version_id', id).maybeSingle().then(ok),
      service.from('clinical_reviews').select('version_id').eq('version_id', id).maybeSingle().then(ok),
    ]);
    if (key) contents.set(id, checkProcedure(key.answer_key, `versión ${id}`));
    const procedure = contents.get(id);
    return procedure ? { id, procedure, reviewed: review !== null } : null;
  };

  return {
    version,
    catalogue: async () => {
      const rows = ok(
        await service
          .from('procedures')
          .select(
            'version:procedure_versions!procedures_current_version_fk (definition, clinical_reviews (version_id))',
          )
          .not('current_version_id', 'is', null)
          .order('title')
          .overrideTypes<
            { version: { definition: CatalogueEntry['definition']; clinical_reviews: unknown } }[],
            { merge: false }
          >(),
      );
      return rows!.map(({ version: v }) => ({ definition: v.definition, reviewed: v.clinical_reviews !== null }));
    },
    current: async (procedureId) => {
      const row = ok(await service.from('procedures').select('current_version_id').eq('id', procedureId).maybeSingle());
      return row?.current_version_id ? version(row.current_version_id) : null;
    },
    create: async (userId, v, mode, now) => {
      const row = ok(
        await service
          .from('attempts')
          .insert({
            user_id: userId,
            procedure_id: v.procedure.id,
            version_id: v.id,
            mode,
            started_at: new Date(now).toISOString(),
          })
          .select('id')
          .single(),
      )!;
      return { id: row.id, userId, versionId: v.id, mode, startedAt: now, finishedAt: null, score: null, events: [] };
    },
    load: (id) => readAttempt(service, id),
    append: async (id, seq, action, at, final) =>
      ok(
        await service.rpc('record_action', {
          target: id,
          action_seq: seq,
          action,
          acted_at: new Date(at).toISOString(),
          final_status: final?.status ?? null,
          final_breakdown: final?.score ?? null,
        }),
      ) as boolean,
    readable: async (id) => {
      const client = await userClient(config);
      const attempt = await readAttempt(client, id);
      if (!attempt) return null;
      const owner = ok(await client.from('profiles').select('full_name').eq('id', attempt.userId).maybeSingle());
      return { ...attempt, owner: owner?.full_name || null };
    },
    history: async (userId) => {
      const rows = ok(
        await (
          await userClient(config)
        )
          .from('attempts')
          .select(
            'id, procedure_id, mode, status, started_at, score, passed, version:procedure_versions (procedures!procedure_versions_procedure_id_fkey (title))',
          )
          .eq('user_id', userId)
          .order('started_at', { ascending: false })
          .limit(100)
          .overrideTypes<
            {
              id: string;
              procedure_id: string;
              mode: Mode;
              status: Status;
              started_at: string;
              score: number | null;
              passed: boolean | null;
              version: { procedures: { title: string } | null } | null;
            }[],
            { merge: false }
          >(),
      );
      return rows!.map((r) => ({
        id: r.id,
        procedureId: r.procedure_id,
        title: r.version?.procedures?.title ?? r.procedure_id,
        mode: r.mode,
        status: r.status,
        startedAt: Date.parse(r.started_at),
        total: r.score,
        passed: r.passed,
      }));
    },
  };
}
