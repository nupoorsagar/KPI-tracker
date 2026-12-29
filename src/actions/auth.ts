"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { firstError, signInSchema, signUpSchema } from "@/lib/validation";

export type AuthState = { error?: string; message?: string } | undefined;

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error: /confirm/i.test(error.message)
        ? "Please confirm your email first. Check your inbox for the link."
        : "Incorrect email or password.",
    };
  }

  const next = String(formData.get("next") ?? "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    department: formData.get("department") ?? "",
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (await headers()).get("origin") ??
    "http://localhost:3000";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/confirm`,
      data: { full_name: parsed.data.fullName, department: parsed.data.department || null },
    },
  });

  if (error) {
    // The DB domain trigger surfaces as a generic "Database error saving new user".
    if (/database error/i.test(error.message)) {
      return { error: "Sign-ups are limited to approved company email domains." };
    }
    return { error: error.message };
  }

  // Email confirmation off: we already have a session.
  if (data.session) redirect("/");

  return { message: "Check your inbox to confirm your email, then sign in." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

const OTP_TYPES = ["email", "signup", "invite", "magiclink", "recovery", "email_change"] as const;

/**
 * Confirms an email from the /auth/verify page. Runs only when a person
 * presses "Confirm", so link scanners can't use up the one-time token.
 */
export async function confirmEmail(formData: FormData) {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const rawType = String(formData.get("type") ?? "email");
  const type = (OTP_TYPES as readonly string[]).includes(rawType)
    ? (rawType as (typeof OTP_TYPES)[number])
    : "email";

  if (!tokenHash) redirect("/login?status=confirm_failed");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) redirect("/login?status=link_expired");

  redirect("/");
}
