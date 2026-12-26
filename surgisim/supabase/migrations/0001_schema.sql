-- GPA SurgiSim: tables and integrity rules. Access control lives in 0002_rls.sql.

create type public.user_role as enum ('student', 'resident', 'instructor', 'admin');
create type public.version_status as enum ('draft', 'published', 'archived');
create type public.attempt_mode as enum ('guided', 'evaluation');
create type public.attempt_status as enum ('in_progress', 'completed', 'failed_critical', 'abandoned');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'student',
  is_clinical_reviewer boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.procedures (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  specialty text not null,
  current_version_id uuid,
  created_at timestamptz not null default now()
);

create table public.procedure_versions (
  id uuid primary key default gen_random_uuid(),
  procedure_id text not null references public.procedures (id) on delete restrict,
  version int not null check (version > 0),
  status public.version_status not null default 'draft',
  definition jsonb not null,
  created_at timestamptz not null default now(),
  unique (procedure_id, version),
  unique (id, procedure_id)
);

alter table public.procedures
  add constraint procedures_current_version_fk
  foreign key (current_version_id, id) references public.procedure_versions (id, procedure_id);

create table public.procedure_answer_keys (
  version_id uuid primary key references public.procedure_versions (id) on delete cascade,
  answer_key jsonb not null
);

-- A surgeon's approval applies to one exact version: editing content needs a new review.
create table public.clinical_reviews (
  version_id uuid primary key references public.procedure_versions (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id),
  notes text not null default '',
  reviewed_at timestamptz not null default now()
);

create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  instructor_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.cohort_join_codes (
  cohort_id uuid primary key references public.cohorts (id) on delete cascade,
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
);

create table public.cohort_members (
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (cohort_id, user_id)
);
create index cohort_members_user_idx on public.cohort_members (user_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  procedure_id text not null references public.procedures (id),
  due_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  procedure_id text not null,
  version_id uuid not null,
  assignment_id uuid references public.assignments (id) on delete set null,
  mode public.attempt_mode not null,
  status public.attempt_status not null default 'in_progress',
  score numeric(5, 2) check (score between 0 and 100),
  phase_scores jsonb,
  passed boolean,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (version_id, procedure_id) references public.procedure_versions (id, procedure_id),
  check ((status = 'in_progress') = (finished_at is null))
);
create index attempts_user_idx on public.attempts (user_id, started_at desc);

-- Append-only log. The server replays it to compute the score.
create table public.attempt_events (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  seq int not null check (seq >= 0),
  step_id text,
  type text not null,
  payload jsonb not null default '{}',
  occurred_at timestamptz not null default now(),
  unique (attempt_id, seq)
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.attempts (id) on delete cascade,
  code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  issued_at timestamptz not null default now()
);

-- Published content is immutable, so old attempts keep meaning what they meant.
create function public.protect_published_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' then
    if tg_op = 'DELETE' then
      raise exception 'published versions cannot be deleted';
    end if;
    if new.definition is distinct from old.definition
       or new.procedure_id <> old.procedure_id
       or new.version <> old.version
       or new.status = 'draft' then
      raise exception 'published versions are immutable';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger protect_published_version
  before update or delete on public.procedure_versions
  for each row execute function public.protect_published_version();

create function public.protect_published_key() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.procedure_versions v where v.id = old.version_id and v.status <> 'draft') then
    raise exception 'published answer keys are immutable';
  end if;
  return new;
end $$;

create trigger protect_published_key
  before update on public.procedure_answer_keys
  for each row execute function public.protect_published_key();

-- An attempt may only count for an assignment of the user's own cohort and procedure.
create function public.check_attempt_assignment() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.assignment_id is not null and not exists (
    select 1
    from public.assignments a
    join public.cohort_members m on m.cohort_id = a.cohort_id and m.user_id = new.user_id
    where a.id = new.assignment_id and a.procedure_id = new.procedure_id
  ) then
    raise exception 'assignment does not apply to this attempt';
  end if;
  return new;
end $$;

create trigger check_attempt_assignment
  before insert on public.attempts
  for each row execute function public.check_attempt_assignment();

-- Certificates: passed evaluation of a clinically approved version, even for the server.
create function public.check_certificate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.attempts a
    join public.clinical_reviews r on r.version_id = a.version_id
    where a.id = new.attempt_id and a.mode = 'evaluation' and a.status = 'completed' and a.passed
  ) then
    raise exception 'attempt is not eligible for a certificate';
  end if;
  return new;
end $$;

create trigger check_certificate
  before insert or update on public.certificates
  for each row execute function public.check_certificate();
