-- Server-side writes. Each function is one transaction, so an attempt is never
-- left finished without a score, nor a version published without its answers.

-- Holds the whole result: total, parts and phases (src/scoring/score.ts).
alter table public.attempts rename column phase_scores to breakdown;
alter table public.attempts
  add constraint finished_attempts_have_a_score
  check (status not in ('completed', 'failed_critical') or (score is not null and breakdown is not null));

grant select, insert, update, delete on all tables in schema public to service_role;

-- Returns false when the action does not come next (a retry, or another tab).
create function public.record_action(
  target uuid, action_seq int, action jsonb, acted_at timestamptz,
  final_status public.attempt_status default null, final_breakdown jsonb default null
) returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.attempts where id = target and status = 'in_progress' for update;
  if not found or action_seq <> (select count(*) from public.attempt_events where attempt_id = target) then
    return false;
  end if;
  insert into public.attempt_events (attempt_id, seq, type, payload, occurred_at)
  values (target, action_seq, action ->> 'type', action, acted_at);
  if final_status is not null then
    update public.attempts
    set status = final_status, finished_at = acted_at, breakdown = final_breakdown,
        score = (final_breakdown ->> 'total')::numeric, passed = (final_breakdown ->> 'passed')::boolean
    where id = target;
  end if;
  return true;
end $$;

-- Publishes a new version, or returns the current one if nothing changed (and
-- with it, its clinical approval).
create function public.publish_procedure(definition jsonb, answer_key jsonb)
returns uuid language plpgsql set search_path = '' as $$
#variable_conflict use_variable
declare
  target text := definition ->> 'id';
  current uuid;
  created uuid;
begin
  insert into public.procedures (id, title, specialty)
  values (target, definition ->> 'title', definition ->> 'specialty')
  on conflict (id) do nothing;
  select p.current_version_id into current from public.procedures p where p.id = target for update;
  if exists (
    select 1 from public.procedure_versions v join public.procedure_answer_keys k on k.version_id = v.id
    where v.id = current and v.definition = definition and k.answer_key = answer_key
  ) then
    return current;
  end if;

  insert into public.procedure_versions (procedure_id, version, status, definition)
  select target, coalesce(max(v.version), 0) + 1, 'published', definition
  from public.procedure_versions v where v.procedure_id = target
  returning id into created;
  insert into public.procedure_answer_keys (version_id, answer_key) values (created, answer_key);
  update public.procedure_versions v set status = 'archived' where v.id = current;
  update public.procedures p
  set title = definition ->> 'title', specialty = definition ->> 'specialty', current_version_id = created
  where p.id = target;
  return created;
end $$;

revoke execute on function
  public.record_action(uuid, int, jsonb, timestamptz, public.attempt_status, jsonb),
  public.publish_procedure(jsonb, jsonb)
from public, anon, authenticated;
grant execute on function
  public.record_action(uuid, int, jsonb, timestamptz, public.attempt_status, jsonb),
  public.publish_procedure(jsonb, jsonb)
to service_role;
