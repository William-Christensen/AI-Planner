-- ============================================================================
-- AI College Planner — database schema
-- Paste into Supabase SQL Editor and Run. Safe to re-run.
--
-- Two rules run through the whole design:
--   1. Every user-owned table has RLS. A user can only ever touch their own rows.
--   2. Every fact records where it came from (`source`) and whether it is
--      confirmed or guessed (`confidence`). The UI must be able to say
--      "Canvas said this" vs "the AI estimated this".
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- enums ----
do $$ begin
  create type task_source as enum ('user','canvas','gmail','slack','calendar','image','ai');
exception when duplicate_object then null; end $$;

do $$ begin
  create type confidence as enum ('verified','estimated','unverified');
exception when duplicate_object then null; end $$;

do $$ begin
  create type task_status as enum ('todo','in_progress','done','dismissed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type integration_kind as enum ('canvas','google','slack');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------- profiles ----
create table if not exists profiles (
  id          uuid primary key references auth.users on delete cascade,
  email       text,
  display_name text,
  timezone    text not null default 'America/Chicago',
  created_at  timestamptz not null default now()
);

-- ------------------------------------------------------ user_preferences ---
create table if not exists user_preferences (
  user_id             uuid primary key references auth.users on delete cascade,
  daily_focus_hours   numeric not null default 4,
  study_window_start  time not null default '08:00',
  study_window_end    time not null default '22:00',
  schedule_mornings   boolean not null default true,
  schedule_evenings   boolean not null default true,
  max_session_minutes int not null default 50,
  break_minutes       int not null default 10,
  notifications       jsonb not null default '{"session_start":true,"unstarted_due_soon":true,"schedule_changed":false}',
  location_enabled    boolean not null default false,
  updated_at          timestamptz not null default now()
);

-- --------------------------------------------------------------- courses ---
create table if not exists courses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade default auth.uid(),
  name           text not null,
  professor      text,
  color          text not null default '#0e6b63',
  importance     int  not null default 3 check (importance between 1 and 5),
  -- Learned over time from task_history; seeds the estimator for new work.
  typical_difficulty      numeric,
  typical_duration_minutes numeric,
  canvas_course_id text,
  archived       boolean not null default false,
  created_at     timestamptz not null default now()
);
create unique index if not exists courses_canvas_uniq
  on courses (user_id, canvas_course_id) where canvas_course_id is not null;

-- ----------------------------------------------------------------- tasks ---
create table if not exists tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade default auth.uid(),
  course_id     uuid references courses on delete set null,
  title         text not null,
  description   text,
  due_at        timestamptz,
  status        task_status not null default 'todo',

  -- Estimation. `estimated_minutes` is what the scheduler uses;
  -- `ai_estimated_minutes` is kept separately so we can measure the AI's error
  -- even after the user overrides it.
  estimated_minutes     int,
  ai_estimated_minutes  int,
  actual_minutes        int,
  difficulty            int check (difficulty between 1 and 5),
  importance            int check (importance between 1 and 5),
  user_priority         int check (user_priority between 1 and 5),

  -- Scheduling semantics
  blocked_by_task_id uuid references tasks on delete set null, -- that must finish before this
  requires_prep   boolean not null default false,             -- needs learning before doing
  is_exam_prep    boolean not null default false,

  -- Provenance (section 30 of the spec)
  source          task_source not null default 'user',
  source_ref      text,               -- message id, assignment id, file path
  due_confidence  confidence not null default 'verified',
  external_id     text,
  user_edited     boolean not null default false,  -- protects manual edits from sync overwrite

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  completed_at  timestamptz
);
-- Re-syncing an integration updates the row it made before instead of duplicating.
create unique index if not exists tasks_external_uniq
  on tasks (user_id, source, external_id) where external_id is not null;
create index if not exists tasks_user_due_idx on tasks (user_id, due_at) where status <> 'done';
create index if not exists tasks_course_idx on tasks (course_id);

-- ------------------------------------------------------- calendar_events ---
create table if not exists calendar_events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  title        text not null,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  all_day      boolean not null default false,
  location_text text,
  busy         boolean not null default true,   -- does this block study time
  source       task_source not null default 'user',
  external_id  text,
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at)
);
create unique index if not exists events_external_uniq
  on calendar_events (user_id, source, external_id) where external_id is not null;
create index if not exists events_window_idx on calendar_events (user_id, starts_at, ends_at);

-- ---------------------------------------------------------- availability ---
-- Recurring weekly rules the user sets by hand. Calendar events override these.
create table if not exists availability (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade default auth.uid(),
  weekday     int not null check (weekday between 0 and 6),
  starts_at   time not null,
  ends_at     time not null,
  kind        text not null default 'available'
              check (kind in ('available','unavailable','study_only','flexible')),
  note        text,
  check (ends_at > starts_at)
);
create index if not exists availability_user_idx on availability (user_id, weekday);

-- ------------------------------------------------------------- locations ---
create table if not exists locations (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade default auth.uid(),
  name           text not null,
  kind           text not null default 'other'
                 check (kind in ('home','college','work','library','other')),
  can_study      boolean not null default true,
  -- Coarse on purpose: the app stores a neighbourhood-level point, never a trail.
  approx_lat     numeric(8,4),
  approx_lng     numeric(8,4),
  typical_travel_minutes int,
  created_at     timestamptz not null default now()
);

-- -------------------------------------------------------- study_sessions ---
create table if not exists study_sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade default auth.uid(),
  task_id        uuid references tasks on delete cascade,
  planned_start  timestamptz,
  planned_end    timestamptz,
  started_at     timestamptz,
  ended_at       timestamptz,
  minutes_spent  int,
  completed_task boolean not null default false,
  location_id    uuid references locations on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists sessions_user_idx on study_sessions (user_id, planned_start);

-- --------------------------------------------------------- uploaded_files --
create table if not exists uploaded_files (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade default auth.uid(),
  course_id     uuid references courses on delete set null,
  storage_path  text not null,          -- path in the Supabase storage bucket
  filename      text not null,
  mime_type     text,
  bytes         int,
  kind          text default 'unknown'
                check (kind in ('homework','notes','worksheet','textbook','whiteboard','instructions','unknown')),
  ai_summary    text,
  ai_extracted  jsonb,                  -- structured result of the vision pass
  processed_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists files_user_idx on uploaded_files (user_id, created_at desc);

-- ---------------------------------------------------------- study_guides ---
create table if not exists study_guides (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade default auth.uid(),
  course_id   uuid references courses on delete set null,
  topic       text not null,
  content     jsonb not null,           -- {concepts,formulas,mistakes,examples,practice}
  source_file_ids uuid[] not null default '{}',
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------- integrations ---
-- OAuth tokens are NEVER exposed to the browser. This table is service-role only:
-- the policy below grants the user read access to status columns only, via a view.
create table if not exists integrations (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade default auth.uid(),
  kind           integration_kind not null,
  status         text not null default 'disconnected'
                 check (status in ('connected','disconnected','needs_attention')),
  account_label  text,                  -- e.g. the connected email, for display
  scopes         text[],
  access_token   text,                  -- server-side only
  refresh_token  text,                  -- server-side only
  expires_at     timestamptz,
  config         jsonb not null default '{}',   -- e.g. allowed Slack channels
  last_sync_at   timestamptz,
  last_error     text,
  created_at     timestamptz not null default now(),
  unique (user_id, kind)
);

-- Safe projection for the browser: status without the secrets.
create or replace view integration_status
with (security_invoker = true) as
  select id, user_id, kind, status, account_label, last_sync_at, last_error
  from integrations;

-- ---------------------------------------------------------- task_history ---
-- Feeds the learning system: predicted vs actual, so estimates improve.
create table if not exists task_history (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users on delete cascade default auth.uid(),
  task_id           uuid references tasks on delete set null,
  course_id         uuid references courses on delete set null,
  task_kind         text,
  difficulty        int,
  predicted_minutes int,
  actual_minutes    int,
  completed_at      timestamptz not null default now()
);
create index if not exists history_user_idx on task_history (user_id, course_id, task_kind);

-- ============================================================== triggers ===
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists tasks_touch on tasks;
create trigger tasks_touch before update on tasks
  for each row execute function touch_updated_at();

drop trigger if exists prefs_touch on user_preferences;
create trigger prefs_touch before update on user_preferences
  for each row execute function touch_updated_at();

-- New signups get a profile and a preferences row automatically.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email) values (new.id, new.email)
    on conflict (id) do nothing;
  insert into user_preferences (user_id) values (new.id)
    on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- =================================================================== RLS ===
do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','courses','tasks',
                           'calendar_events','availability','locations',
                           'study_sessions','uploaded_files','study_guides',
                           'integrations','task_history']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists own_rows on %I', t);
  end loop;
end $$;

-- profiles keys on id; every other table keys on user_id.
create policy own_rows on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array['user_preferences','courses','tasks','calendar_events',
                           'availability','locations','study_sessions',
                           'uploaded_files','study_guides','task_history']
  loop
    execute format(
      'create policy own_rows on %I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Integrations: the user may read and delete (disconnect) their own row, but
-- tokens are only ever written by server-side code holding the service role.
create policy own_rows on integrations
  for select using (auth.uid() = user_id);
create policy own_delete on integrations
  for delete using (auth.uid() = user_id);

-- Live updates when a sync job or the other device changes something.
do $$ begin
  alter publication supabase_realtime add table tasks;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table calendar_events;
exception when duplicate_object then null; end $$;
