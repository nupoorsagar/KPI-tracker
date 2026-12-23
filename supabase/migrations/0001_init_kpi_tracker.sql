-- =============================================================================
-- 0001_init_kpi_tracker.sql
-- Open-Company KPI Tracker: schema, domain gate, RLS, RPCs, realtime.
--
-- Privacy model in one paragraph:
--   * Non-sensitive task metadata (status, dates, privacy flag, owner) lives in
--     public.tasks and is readable by every signed-in colleague.
--   * The sensitive payload (title, notes) lives in public.task_details, which
--     RLS only returns to the owner, or to everyone when the task is public.
--   * public.tasks_feed is a security_invoker view, so it runs with the
--     caller's RLS: private titles and notes come back as NULL for non-owners.
--   * Only objectives and tasks are in the realtime publication. task_details
--     is never broadcast; clients just re-fetch through RLS on change.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Shared helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Company domain gate
-- -----------------------------------------------------------------------------
create table public.allowed_email_domains (
  domain     text primary key check (domain = lower(domain) and domain <> ''),
  created_at timestamptz not null default now()
);

insert into public.allowed_email_domains (domain) values
  ('ultralinkit.com'),
  ('smartwaypharma.co.uk');

create or replace function public.enforce_allowed_email_domain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_domain text;
begin
  if new.email is null or position('@' in new.email) = 0 then
    raise exception 'A company email address is required.'
      using errcode = 'KP001';
  end if;

  v_domain := lower(split_part(new.email, '@', 2));

  if not exists (
    select 1 from public.allowed_email_domains d where d.domain = v_domain
  ) then
    raise exception 'Sign-ups are restricted to approved company email domains.'
      using errcode = 'KP001';
  end if;

  return new;
end;
$$;

-- Also fires when an existing user changes their email, so the gate can't be
-- sidestepped by signing up and then switching to a personal address.
create trigger enforce_allowed_email_domain
  before insert or update of email on auth.users
  for each row execute function public.enforce_allowed_email_domain();

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text,
  department  text,
  role        text not null default 'member' check (role in ('member', 'admin')),
  created_at  timestamptz not null default now()
);

create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  color       text not null default 'slate'
              check (color in ('slate','blue','emerald','amber','rose','violet','cyan','orange')),
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.objectives (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  project_id    uuid references public.projects (id) on delete set null,
  title         text not null check (char_length(btrim(title)) between 1 and 200),
  period        text not null default 'Q1 2027' check (char_length(period) between 1 and 40),
  status        text not null default 'active' check (status in ('active', 'completed', 'archived')),
  progress      integer not null default 0 check (progress between 0 and 100),
  progress_mode text not null default 'auto' check (progress_mode in ('auto', 'manual')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- No sensitive text in this table: it is readable by everyone and broadcast
-- over realtime.
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  objective_id uuid not null references public.objectives (id) on delete cascade,
  owner_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status       text not null default 'todo' check (status in ('todo', 'in_progress', 'blocked', 'done')),
  due_date     date,
  is_private   boolean not null default false,
  position     integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Confidential payload, 1:1 with tasks.
create table public.task_details (
  task_id    uuid primary key references public.tasks (id) on delete cascade,
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  notes      text check (notes is null or char_length(notes) <= 5000),
  updated_at timestamptz not null default now()
);

create index projects_owner_idx        on public.projects (owner_id);
create index objectives_owner_idx      on public.objectives (owner_id);
create index objectives_project_idx    on public.objectives (project_id);
create index objectives_status_idx     on public.objectives (status);
create index tasks_objective_pos_idx   on public.tasks (objective_id, position);
create index tasks_owner_idx           on public.tasks (owner_id);
create index task_details_owner_idx    on public.task_details (owner_id);

create trigger projects_set_updated_at     before update on public.projects
  for each row execute function public.set_updated_at();
create trigger objectives_set_updated_at   before update on public.objectives
  for each row execute function public.set_updated_at();
create trigger tasks_set_updated_at        before update on public.tasks
  for each row execute function public.set_updated_at();
create trigger task_details_set_updated_at before update on public.task_details
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Integrity triggers (ownership must line up across related rows)
-- -----------------------------------------------------------------------------

-- An objective may only be linked to a project with the same owner.
create or replace function public.check_objective_project_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is not null and not exists (
    select 1 from public.projects p
    where p.id = new.project_id and p.owner_id = new.owner_id
  ) then
    raise exception 'You can only link objectives to your own projects.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger objectives_check_project_owner
  before insert or update of project_id, owner_id on public.objectives
  for each row execute function public.check_objective_project_owner();

-- A task's owner must be the owner of its objective.
create or replace function public.check_task_objective_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.objectives o
    where o.id = new.objective_id and o.owner_id = new.owner_id
  ) then
    raise exception 'Tasks can only be added to your own objectives.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tasks_check_objective_owner
  before insert or update of objective_id, owner_id on public.tasks
  for each row execute function public.check_task_objective_owner();

-- task_details.owner_id must match tasks.owner_id.
create or replace function public.check_task_details_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.tasks t
    where t.id = new.task_id and t.owner_id = new.owner_id
  ) then
    raise exception 'Task details must belong to the task owner.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger task_details_check_owner
  before insert or update of task_id, owner_id on public.task_details
  for each row execute function public.check_task_details_owner();

-- When a title or notes change, touch the parent task so realtime subscribers
-- hear "something changed" without the text itself going over the socket.
create or replace function public.touch_parent_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tasks set updated_at = now() where id = new.task_id;
  return new;
end;
$$;

create trigger task_details_touch_task
  after insert or update on public.task_details
  for each row execute function public.touch_parent_task();

-- -----------------------------------------------------------------------------
-- 4. Objective progress: auto = % of done tasks, manual = user value
-- -----------------------------------------------------------------------------
create or replace function public.compute_objective_progress(p_objective_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    round(100.0 * count(*) filter (where t.status = 'done') / nullif(count(*), 0))::integer,
    0
  )
  from public.tasks t
  where t.objective_id = p_objective_id;
$$;

-- In auto mode the stored progress is always the computed value, whatever the
-- client sent. Switching to auto recalculates straight away.
create or replace function public.objectives_apply_progress_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.progress_mode = 'auto' then
    new.progress := public.compute_objective_progress(new.id);
  end if;
  return new;
end;
$$;

create trigger objectives_apply_progress_mode
  before insert or update of progress, progress_mode on public.objectives
  for each row execute function public.objectives_apply_progress_mode();

create or replace function public.tasks_refresh_objective_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.objectives
       set progress = public.compute_objective_progress(old.objective_id)
     where id = old.objective_id and progress_mode = 'auto';
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update public.objectives
       set progress = public.compute_objective_progress(new.objective_id)
     where id = new.objective_id and progress_mode = 'auto';
  end if;
  return null;
end;
$$;

create trigger tasks_refresh_objective_progress
  after insert or delete or update of status, objective_id on public.tasks
  for each row execute function public.tasks_refresh_objective_progress();

-- -----------------------------------------------------------------------------
-- 5. New-user profile
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, department)
  values (
    new.id,
    lower(new.email),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'department'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security
-- -----------------------------------------------------------------------------
alter table public.allowed_email_domains enable row level security;
alter table public.profiles              enable row level security;
alter table public.projects              enable row level security;
alter table public.objectives            enable row level security;
alter table public.tasks                 enable row level security;
alter table public.task_details          enable row level security;

-- Domain list: readable by anyone (the signup page may show it). No writes
-- from the API; manage it in the SQL editor.
create policy "allowed domains are readable"
  on public.allowed_email_domains for select
  to anon, authenticated
  using (true);

-- Profiles: everyone signed in can read; you can only edit your own.
-- Rows are created by handle_new_user and removed with auth.users, so there
-- are no insert/delete policies. Column grants below stop users promoting
-- themselves to admin.
create policy "profiles are readable by colleagues"
  on public.profiles for select to authenticated
  using (true);

create policy "users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Projects
create policy "projects are readable by colleagues"
  on public.projects for select to authenticated using (true);
create policy "owners insert projects"
  on public.projects for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owners update projects"
  on public.projects for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "owners delete projects"
  on public.projects for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Objectives
create policy "objectives are readable by colleagues"
  on public.objectives for select to authenticated using (true);
create policy "owners insert objectives"
  on public.objectives for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owners update objectives"
  on public.objectives for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "owners delete objectives"
  on public.objectives for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Tasks (metadata only)
create policy "tasks are readable by colleagues"
  on public.tasks for select to authenticated using (true);
create policy "owners insert tasks"
  on public.tasks for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owners update tasks"
  on public.tasks for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "owners delete tasks"
  on public.tasks for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Task details: the owner always; everyone else only for public tasks.
create policy "task details readable by owner or when task is public"
  on public.task_details for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.tasks t
      where t.id = task_details.task_id and t.is_private = false
    )
  );
create policy "owners insert task details"
  on public.task_details for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owners update task details"
  on public.task_details for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "owners delete task details"
  on public.task_details for delete to authenticated
  using (owner_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 7. Privileges (explicit, so the result doesn't depend on project defaults)
-- -----------------------------------------------------------------------------
revoke all on public.allowed_email_domains, public.profiles, public.projects,
              public.objectives, public.tasks, public.task_details
  from anon, authenticated;

grant select on public.allowed_email_domains to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, department) on public.profiles to authenticated;

grant select, insert, update, delete
  on public.projects, public.objectives, public.tasks, public.task_details
  to authenticated;

-- -----------------------------------------------------------------------------
-- 8. tasks_feed view (runs with the caller's RLS)
-- -----------------------------------------------------------------------------
create view public.tasks_feed
with (security_invoker = true)
as
select
  t.id,
  t.objective_id,
  t.owner_id,
  t.status,
  t.due_date,
  t.is_private,
  t.position,
  t.created_at,
  t.updated_at,
  d.title,          -- NULL for non-owners when the task is private
  d.notes,          -- NULL for non-owners when the task is private
  p.full_name  as owner_name,
  p.email      as owner_email,
  p.department as owner_department
from public.tasks t
join public.profiles p on p.id = t.owner_id
left join public.task_details d on d.task_id = t.id;

revoke all on public.tasks_feed from anon, authenticated;
grant select on public.tasks_feed to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Atomic RPCs
-- -----------------------------------------------------------------------------
create or replace function public.create_task_with_details(
  p_objective_id uuid,
  p_title        text,
  p_notes        text    default null,
  p_due_date     date    default null,
  p_is_private   boolean default false,
  p_status       text    default 'todo'
)
returns uuid
language plpgsql
security invoker            -- RLS still applies as a second line of defence
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_task_id uuid;
  v_pos     integer;
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  if p_title is null or char_length(btrim(p_title)) = 0 then
    raise exception 'A task title is required.' using errcode = '22023';
  end if;

  -- Ownership check; lock the objective so concurrent inserts get distinct positions.
  perform 1 from public.objectives o
   where o.id = p_objective_id and o.owner_id = v_uid
   for update;
  if not found then
    raise exception 'Objective not found or not yours.' using errcode = '42501';
  end if;

  select coalesce(max(t.position) + 1, 0) into v_pos
    from public.tasks t where t.objective_id = p_objective_id;

  insert into public.tasks (objective_id, owner_id, status, due_date, is_private, position)
  values (p_objective_id, v_uid, coalesce(p_status, 'todo'), p_due_date, coalesce(p_is_private, false), v_pos)
  returning id into v_task_id;

  insert into public.task_details (task_id, owner_id, title, notes)
  values (v_task_id, v_uid, btrim(p_title), nullif(btrim(p_notes), ''));

  return v_task_id;
end;
$$;

create or replace function public.set_task_privacy(
  p_task_id     uuid,
  p_is_private  boolean,
  p_clear_notes boolean default false
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  perform 1 from public.tasks t
   where t.id = p_task_id and t.owner_id = v_uid
   for update;
  if not found then
    raise exception 'Task not found or not yours.' using errcode = '42501';
  end if;

  update public.tasks set is_private = p_is_private where id = p_task_id;

  if p_is_private and coalesce(p_clear_notes, false) then
    update public.task_details set notes = null where task_id = p_task_id;
  end if;
end;
$$;

revoke all on function public.create_task_with_details(uuid, text, text, date, boolean, text) from public, anon;
revoke all on function public.set_task_privacy(uuid, boolean, boolean) from public, anon;
grant execute on function public.create_task_with_details(uuid, text, text, date, boolean, text) to authenticated;
grant execute on function public.set_task_privacy(uuid, boolean, boolean) to authenticated;

-- Internal helpers are not part of the API.
revoke all on function public.compute_objective_progress(uuid) from public, anon, authenticated;
revoke all on function public.enforce_allowed_email_domain()   from public, anon, authenticated;
revoke all on function public.handle_new_user()                from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 10. Realtime: objectives + tasks only. task_details is deliberately absent.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.objectives, public.tasks;
  end if;
end;
$$;
