-- 0002_revoke_trigger_function_execute.sql
-- Clears Supabase advisor lints 0028/0029: SECURITY DEFINER trigger functions
-- in the exposed public schema were EXECUTE-able by anon/authenticated.
-- Postgres won't run trigger functions outside a trigger anyway, and EXECUTE is
-- only checked when a trigger is created, not when it fires, so the triggers
-- keep working after this revoke.

revoke execute on function public.check_objective_project_owner()    from public, anon, authenticated;
revoke execute on function public.check_task_objective_owner()       from public, anon, authenticated;
revoke execute on function public.check_task_details_owner()         from public, anon, authenticated;
revoke execute on function public.touch_parent_task()                from public, anon, authenticated;
revoke execute on function public.objectives_apply_progress_mode()   from public, anon, authenticated;
revoke execute on function public.tasks_refresh_objective_progress() from public, anon, authenticated;
revoke execute on function public.set_updated_at()                   from public, anon, authenticated;
