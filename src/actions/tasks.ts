"use server";

import {
  firstError,
  idSchema,
  taskCreateSchema,
  taskDetailsSchema,
  taskDueDateSchema,
  taskPrivacySchema,
  taskStatusSchema,
} from "@/lib/validation";
import { type ActionResult, fail, friendlyError, ok, requireUser, revalidateBoards } from "./_shared";

/** Atomic insert into tasks + task_details via the create_task_with_details RPC. */
export async function createTask(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = taskCreateSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { data, error } = await supabase.rpc("create_task_with_details", {
    p_objective_id: parsed.data.objectiveId,
    p_title: parsed.data.title,
    p_notes: parsed.data.notes ?? undefined,
    p_due_date: parsed.data.dueDate ?? undefined,
    p_is_private: parsed.data.isPrivate,
  });
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return { ok: true, data: { id: data } };
}

export async function updateTaskStatus(input: unknown): Promise<ActionResult> {
  const parsed = taskStatusSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { error } = await supabase
    .from("tasks")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function updateTaskDueDate(input: unknown): Promise<ActionResult> {
  const parsed = taskDueDateSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { error } = await supabase
    .from("tasks")
    .update({ due_date: parsed.data.dueDate })
    .eq("id", parsed.data.id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

/** Atomic privacy toggle via the set_task_privacy RPC. */
export async function setTaskPrivacy(input: unknown): Promise<ActionResult> {
  const parsed = taskPrivacySchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { error } = await supabase.rpc("set_task_privacy", {
    p_task_id: parsed.data.id,
    p_is_private: parsed.data.isPrivate,
    p_clear_notes: parsed.data.clearNotes,
  });
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function updateTaskDetails(input: unknown): Promise<ActionResult> {
  const parsed = taskDetailsSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const patch: { title?: string; notes?: string | null } = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.notes !== undefined) patch.notes = parsed.data.notes || null;
  if (Object.keys(patch).length === 0) return ok;

  const { error } = await supabase
    .from("task_details")
    .update(patch)
    .eq("task_id", parsed.data.id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function deleteTask(input: unknown): Promise<ActionResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  // task_details is removed by ON DELETE CASCADE.
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", parsed.data.id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}
