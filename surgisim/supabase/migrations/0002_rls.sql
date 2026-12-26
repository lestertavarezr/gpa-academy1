-- Row Level Security. Scores, events and certificates are written only by the
-- server (service_role), never by the browser.

-- Helpers live outside `public` so the API does not expose them. They are
-- security definer to avoid policies that recurse into each other.
create schema private;
grant usage on schema private to authenticated, service_role;

create function private.app_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.app_role() = 'admin', false)
$$;

create function private.teaches_cohort(cohort uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.app_role() in ('instructor', 'admin') and exists (
    select 1 from public.cohorts c where c.id = cohort and c.instructor_id = auth.uid()
  )
$$;

create function private.teaches_student(student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.app_role() in ('instructor', 'admin') and exists (
    select 1
    from public.cohorts c
    join public.cohort_members m on m.cohort_id = c.id
    where c.instructor_id = auth.uid() and m.user_id = student
  )
$$;

create function private.member_of(cohort uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cohort_members m where m.cohort_id = cohort and m.user_id = auth.uid())
$$;

-- New accounts are always students; the role is never read from signup metadata.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Supabase grants everything on new public tables by default: take it back.
revoke all on
  public.profiles, public.procedures, public.procedure_versions, public.procedure_answer_keys,
  public.clinical_reviews, public.cohorts, public.cohort_join_codes, public.cohort_members,
  public.assignments, public.attempts, public.attempt_events, public.certificates
from anon, authenticated;

grant select on
  public.profiles, public.procedures, public.procedure_versions, public.procedure_answer_keys,
  public.clinical_reviews, public.cohorts, public.cohort_join_codes, public.cohort_members,
  public.assignments, public.attempts, public.attempt_events, public.certificates
to authenticated;

grant update (full_name) on public.profiles to authenticated;
grant insert, update on public.procedures, public.procedure_answer_keys to authenticated;
grant insert, update, delete on public.procedure_versions, public.cohorts, public.assignments to authenticated;
grant update (code) on public.cohort_join_codes to authenticated;
grant insert, delete on public.cohort_members to authenticated;

alter table public.profiles enable row level security;
alter table public.procedures enable row level security;
alter table public.procedure_versions enable row level security;
alter table public.procedure_answer_keys enable row level security;
alter table public.clinical_reviews enable row level security;
alter table public.cohorts enable row level security;
alter table public.cohort_join_codes enable row level security;
alter table public.cohort_members enable row level security;
alter table public.assignments enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_events enable row level security;
alter table public.certificates enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin() or private.teaches_student(id));
create policy profiles_rename on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy procedures_read on public.procedures for select to authenticated
  using (current_version_id is not null or private.is_admin());
create policy procedures_admin_insert on public.procedures for insert to authenticated
  with check (private.is_admin());
create policy procedures_admin_update on public.procedures for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy versions_read on public.procedure_versions for select to authenticated
  using (status <> 'draft' or private.is_admin());
create policy versions_admin on public.procedure_versions for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy answer_keys_admin on public.procedure_answer_keys for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy reviews_read on public.clinical_reviews for select to authenticated using (true);

create policy cohorts_read on public.cohorts for select to authenticated
  using (instructor_id = auth.uid() or private.member_of(id) or private.is_admin());
create policy cohorts_insert on public.cohorts for insert to authenticated
  with check (private.is_admin() or (instructor_id = auth.uid() and private.app_role() = 'instructor'));
create policy cohorts_update on public.cohorts for update to authenticated
  using (private.is_admin() or private.teaches_cohort(id))
  with check (private.is_admin() or instructor_id = auth.uid());
create policy cohorts_delete on public.cohorts for delete to authenticated
  using (private.is_admin() or private.teaches_cohort(id));

create policy join_codes_read on public.cohort_join_codes for select to authenticated
  using (private.is_admin() or private.teaches_cohort(cohort_id));
create policy join_codes_rotate on public.cohort_join_codes for update to authenticated
  using (private.is_admin() or private.teaches_cohort(cohort_id))
  with check (private.is_admin() or private.teaches_cohort(cohort_id));

create policy members_read on public.cohort_members for select to authenticated
  using (user_id = auth.uid() or private.is_admin() or private.teaches_cohort(cohort_id));
-- Instructors cannot enrol people themselves: membership is what exposes a
-- student's results, so it takes an admin or the student using a join code.
create policy members_admin_insert on public.cohort_members for insert to authenticated
  with check (private.is_admin());
create policy members_delete on public.cohort_members for delete to authenticated
  using (user_id = auth.uid() or private.is_admin() or private.teaches_cohort(cohort_id));

create policy assignments_read on public.assignments for select to authenticated
  using (private.member_of(cohort_id) or private.teaches_cohort(cohort_id) or private.is_admin());
create policy assignments_write on public.assignments for all to authenticated
  using (private.teaches_cohort(cohort_id) or private.is_admin())
  with check (private.teaches_cohort(cohort_id) or private.is_admin());

create policy attempts_read on public.attempts for select to authenticated
  using (user_id = auth.uid() or private.teaches_student(user_id) or private.is_admin());
-- The subqueries below are themselves filtered by attempts_read.
create policy events_read on public.attempt_events for select to authenticated
  using (exists (select 1 from public.attempts a where a.id = attempt_id));
create policy certificates_read on public.certificates for select to authenticated
  using (exists (select 1 from public.attempts a where a.id = attempt_id));

create function private.create_join_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.cohort_join_codes (cohort_id) values (new.id);
  return new;
end $$;

create trigger create_join_code
  after insert on public.cohorts
  for each row execute function private.create_join_code();

create function public.join_cohort(join_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select cohort_id into target from public.cohort_join_codes where code = join_code;
  if target is null then raise exception 'invalid code'; end if;
  insert into public.cohort_members (cohort_id, user_id) values (target, auth.uid())
  on conflict do nothing;
  return target;
end $$;

create function public.set_user_role(target uuid, new_role public.user_role, clinical_reviewer boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'admin only'; end if;
  update public.profiles set role = new_role, is_clinical_reviewer = clinical_reviewer where id = target;
  if not found then raise exception 'unknown user'; end if;
end $$;

create function public.approve_version(target uuid, review_notes text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_clinical_reviewer) then
    raise exception 'clinical reviewers only';
  end if;
  if not exists (select 1 from public.procedure_versions v where v.id = target and v.status = 'published') then
    raise exception 'only published versions can be approved';
  end if;
  insert into public.clinical_reviews (version_id, reviewer_id, notes) values (target, auth.uid(), review_notes);
end $$;

revoke execute on function
  public.join_cohort(text), public.set_user_role(uuid, public.user_role, boolean), public.approve_version(uuid, text)
from public, anon;
grant execute on function
  public.join_cohort(text), public.set_user_role(uuid, public.user_role, boolean), public.approve_version(uuid, text)
to authenticated;
