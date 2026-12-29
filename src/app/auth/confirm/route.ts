import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing point for links in Supabase emails.
 *
 * `token_hash` links (our custom template): we do NOT verify here. Mail
 * security scanners (Microsoft Safe Links, VIPRE, ...) open every link before
 * the person does, and a GET that verified would use up the one-time token, so
 * the real click would then fail. Instead we forward to /auth/verify, which
 * only confirms when a person presses the button (a POST scanners don't make).
 *
 * `code` links (Supabase's default template, PKCE): Supabase has already
 * verified the email by the time it redirects here; we just try to start a
 * session. That only works in the browser that signed up, so on failure we
 * tell the user their email is confirmed and send them to sign in.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  if (tokenHash && type) {
    const verify = new URL("/auth/verify", origin);
    verify.searchParams.set("token_hash", tokenHash);
    verify.searchParams.set("type", type);
    return NextResponse.redirect(verify);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
    // Supabase only issues a code after confirming the email.
    return NextResponse.redirect(`${origin}/login?status=confirmed`);
  }

  // Supabase redirects with ?error_code=otp_expired when the link was already
  // used or has timed out.
  const errorCode = searchParams.get("error_code");
  return NextResponse.redirect(
    `${origin}/login?status=${errorCode === "otp_expired" ? "link_expired" : "confirm_failed"}`,
  );
}
