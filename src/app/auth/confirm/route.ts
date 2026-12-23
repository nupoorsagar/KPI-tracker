import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Handles the link in Supabase's confirmation email.
 *
 * Default template (PKCE): Supabase verifies the email on its side, then
 * redirects here with `?code=...`. Exchanging the code for a session needs a
 * verifier cookie set in the browser that signed up. If the link opens in a
 * different browser (common with Outlook/mail apps), the exchange fails, but
 * the email IS already confirmed, so we send the user to sign in.
 *
 * `token_hash` template: verified here directly and works in any browser.
 * See README → "Confirmation emails".
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
    // Supabase only issues a code after confirming the email.
    return NextResponse.redirect(`${origin}/login?status=confirmed`);
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}/`);
    return NextResponse.redirect(`${origin}/login?status=link_expired`);
  }

  // Supabase redirects with ?error_code=otp_expired when the link was already
  // used (e.g. by a mail security scanner) or has timed out.
  const errorCode = searchParams.get("error_code");
  return NextResponse.redirect(
    `${origin}/login?status=${errorCode === "otp_expired" ? "link_expired" : "confirm_failed"}`,
  );
}
