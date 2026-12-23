"use server";

import type { Database } from "@/lib/types/database";
import { DEFAULT_PERIOD } from "@/lib/constants";
import {
  firstError,
  objectiveCreateSchema,
  objectiveProgressSchema,
  objectiveUpdateSchema,
} from "@/lib/validation";
import { type ActionResult, fail, friendlyError, ok, requireUser, revalidateBoards } from "./_shared";

export async function createObjective(input: unknown): Promise<ActionResult> {
  const parsed = objectiveCreateSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { error } = await supabase.from("objectives").insert({
    owner_id: user.id,
    title: parsed.data.title,
    period: parsed.data.period || DEFAULT_PERIOD,
    project_id: parsed.data.projectId ?? null,
  });
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function updateObjective(input: unknown): Promise<ActionResult> {
  const parsed = objectiveUpdateSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { id, title, period, projectId, status } = parsed.data;
  const patch: Database["public"]["Tables"]["objectives"]["Update"] = {};
  if (title !== undefined) patch.title = title;
  if (period !== undefined) patch.period = period;
  if (projectId !== undefined) patch.project_id = projectId;
  if (status !== undefined) patch.status = status;
  if (Object.keys(patch).length === 0) return ok;

  const { error } = await supabase
    .from("objectives")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

/**
 * Switch between auto (% of done tasks, computed in the DB) and manual.
 * In auto mode any progress value sent is ignored by the DB trigger.
 */
export async function setObjectiveProgress(input: unknown): Promise<ActionResult> {
  const parsed = objectiveProgressSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { id, mode, progress } = parsed.data;
  const patch: { progress_mode: "auto" | "manual"; progress?: number } = { progress_mode: mode };
  if (mode === "manual" && progress !== undefined) patch.progress = progress;

  const { error } = await supabase
    .from("objectives")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function setObjectiveStatus(
  id: string,
  status: "active" | "completed" | "archived",
): Promise<ActionResult> {
  return updateObjective({ id, status });
}
