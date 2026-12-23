-- =============================================================================
-- verify_private_task.sql
-- Run in the Supabase SQL editor after applying 0001_init_kpi_tracker.sql.
-- Everything happens inside one transaction that is rolled back at the end,
-- so no test users or tasks are left behind.
--
-- Checks:
--   1. A non-company email is rejected by the domain gate.
--   2. handle_new_user creates profiles.
--   3. A non-owner reading tasks_feed gets NULL title + notes on a private task.
--   4. A non-owner reading task_details directly gets no row for a private task.
--   5. The owner still sees their own private title + notes.
--   6. Public tasks are visible to colleagues.
--   7. A non-owner cannot add tasks to someone else's objective.
--   8. set_task_privacy(..., p_clear_notes => true) wipes notes.
--   9. Auto progress follows done tasks.
-- Each check raises an exception on failure; success prints NOTICE lines and a
-- final "ALL CHECKS PASSED" row.
-- =============================================================================
begin;

-- ---------- fixtures (run as the SQL editor's postgres role) ----------
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('00000000-0000-0000-0000-00000000a11c', 'alice.test@ultralinkit.com',
   '{"full_name":"Alice Test","department":"Engineering"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-000000000b0b', 'bob.test@smartwaypharma.co.uk',
   '{"full_name":"Bob Test","department":"Sales"}', 'authenticated', 'authenticated');

-- 1. domain gate
do $$
begin
  begin
    insert into auth.users (id, email, aud, role)
    values ('00000000-0000-0000-0000-0000000e0e0e', 'eve@gmail.com', 'authenticated', 'authenticated');
    raise exception 'FAIL 1: gmail.com sign-up was accepted';
  exception when sqlstate 'KP001' then
    raise notice 'PASS 1: non-company domain rejected';
  end;
end $$;

-- 2. profiles created
do $$
begin
  if (select count(*) from public.profiles
       where id in ('00000000-0000-0000-0000-00000000a11c',
                    '00000000-0000-0000-0000-000000000b0b')) <> 2 then
    raise exception 'FAIL 2: handle_new_user did not create both profiles';
  end if;
  raise notice 'PASS 2: profiles auto-created';
end $$;

-- ---------- act as Alice (owner) ----------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000a11c","role":"authenticated"}', true);

insert into public.objectives (id, title)
values ('00000000-0000-0000-0000-0000000000b1', 'Ship the KPI tracker');

select public.create_task_with_details(
  '00000000-0000-0000-0000-0000000000b1', 'Secret acquisition prep',
  'Board-only notes', null, true);
select public.create_task_with_details(
  '00000000-0000-0000-0000-0000000000b1', 'Write launch announcement',
  'Public notes', null, false);

-- 5. owner sees own private title
do $$
begin
  if not exists (select 1 from public.tasks_feed
                  where is_private and title = 'Secret acquisition prep'
                    and notes = 'Board-only notes') then
    raise exception 'FAIL 5: owner cannot see own private title/notes';
  end if;
  raise notice 'PASS 5: owner sees own private title and notes';
end $$;

-- ---------- act as Bob (colleague, non-owner) ----------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000b0b","role":"authenticated"}', true);

-- 3. tasks_feed nulls
do $$
declare r record;
begin
  select * into r from public.tasks_feed
   where owner_id = '00000000-0000-0000-0000-00000000a11c' and is_private;
  if r.id is null then
    raise exception 'FAIL 3: private task row not visible at all (metadata should be)';
  end if;
  if r.title is not null or r.notes is not null then
    raise exception 'FAIL 3: LEAK - non-owner saw title=% notes=%', r.title, r.notes;
  end if;
  raise notice 'PASS 3: non-owner gets NULL title and notes on private task';
end $$;

-- 4. task_details direct read
do $$
begin
  if exists (select 1 from public.task_details where title = 'Secret acquisition prep') then
    raise exception 'FAIL 4: LEAK - non-owner read private task_details row';
  end if;
  raise notice 'PASS 4: task_details hides private row from non-owner';
end $$;

-- 6. public task visible
do $$
begin
  if not exists (select 1 from public.tasks_feed
                  where title = 'Write launch announcement' and notes = 'Public notes') then
    raise exception 'FAIL 6: public task title not visible to colleague';
  end if;
  raise notice 'PASS 6: public task visible to colleague';
end $$;

-- 7. cannot write into someone else's objective
do $$
begin
  begin
    perform public.create_task_with_details(
      '00000000-0000-0000-0000-0000000000b1', 'Sneaky task');
    raise exception 'FAIL 7: non-owner added a task to another user''s objective';
  exception when sqlstate '42501' then
    raise notice 'PASS 7: non-owner blocked from foreign objective';
  end;
end $$;

-- ---------- back to Alice ----------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000a11c","role":"authenticated"}', true);

-- 8. set_task_privacy clears notes
do $$
declare v_id uuid;
begin
  select id into v_id from public.tasks_feed where title = 'Write launch announcement';
  perform public.set_task_privacy(v_id, true, true);
  if (select notes from public.task_details where task_id = v_id) is not null then
    raise exception 'FAIL 8: notes were not cleared';
  end if;
  if not (select is_private from public.tasks where id = v_id) then
    raise exception 'FAIL 8: task not marked private';
  end if;
  raise notice 'PASS 8: set_task_privacy made task private and cleared notes';
end $$;

-- 9. auto progress
do $$
declare v_id uuid;
begin
  select id into v_id from public.tasks
   where objective_id = '00000000-0000-0000-0000-0000000000b1'
   order by position limit 1;
  update public.tasks set status = 'done' where id = v_id;
  if (select progress from public.objectives
       where id = '00000000-0000-0000-0000-0000000000b1') <> 50 then
    raise exception 'FAIL 9: expected 50%% auto progress, got %',
      (select progress from public.objectives where id = '00000000-0000-0000-0000-0000000000b1');
  end if;
  raise notice 'PASS 9: auto progress = 50%% with 1 of 2 tasks done';
end $$;

select 'ALL CHECKS PASSED' as result;

rollback;
