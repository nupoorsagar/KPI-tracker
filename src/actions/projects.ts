"use server";

import type { Database } from "@/lib/types/database";
import { firstError, projectCreateSchema, projectUpdateSchema } from "@/lib/validation";
import { type ActionResult, fail, friendlyError, ok, requireUser, revalidateBoards } from "./_shared";

export async function createProject(input: unknown): Promise<ActionResult> {
  const parsed = projectCreateSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { error } = await supabase.from("projects").insert({
    owner_id: user.id,
    name: parsed.data.name,
    color: parsed.data.color,
    description: parsed.data.description || null,
  });
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function updateProject(input: unknown): Promise<ActionResult> {
  const parsed = projectUpdateSchema.safeParse(input);
  if (!parsed.success) return fail(firstError(parsed.error));

  const { supabase, user } = await requireUser();
  if (!user) return fail("Please sign in again.");

  const { id, ...rest } = parsed.data;
  const patch: Database["public"]["Tables"]["projects"]["Update"] = {};
  if (rest.name !== undefined) patch.name = rest.name;
  if (rest.color !== undefined) patch.color = rest.color;
  if (rest.status !== undefined) patch.status = rest.status;
  if (rest.description !== undefined) patch.description = rest.description || null;
  if (Object.keys(patch).length === 0) return ok;

  const { error } = await supabase
    .from("projects")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", user.id);
  if (error) return fail(friendlyError(error));

  revalidateBoards();
  return ok;
}

export async function setProjectArchived(id: string, archived: boolean): Promise<ActionResult> {
  return updateProject({ id, status: archived ? "archived" : "active" });
}
