import "server-only";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/supabase/server";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string };

export const ok = { ok: true } as const;
export const fail = (error: string) => ({ ok: false, error }) as const;

/** Turn a PostgREST / Postgres error into something safe to show a user. */
export function friendlyError(err: { message?: string; code?: string } | null | undefined) {
  if (!err) return "Something went wrong.";
  const msg = err.message ?? "";
  if (err.code === "42501" || /row-level security/i.test(msg)) {
    // Our own triggers/RPCs raise readable 42501 messages; RLS's don't.
    return /row-level security/i.test(msg) ? "You can only change your own items." : msg;
  }
  if (err.code === "23514") return "That value isn't allowed.";
  if (err.code === "22023" || err.code === "P0001") return msg;
  return "Something went wrong. Please try again.";
}

export async function requireUser() {
  const { supabase, user } = await getCurrentUser();
  return { supabase, user };
}

export function revalidateBoards() {
  revalidatePath("/");
  revalidatePath("/my-objectives");
}
