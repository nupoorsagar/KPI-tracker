/**
 * Reads the Supabase URL and key from the environment.
 *
 * The URL is reduced to its origin (https://<ref>.supabase.co). The dashboard's
 * Data API page shows the URL with `/rest/v1` on the end, and pasting that in
 * makes auth calls go to /rest/v1/auth/v1/..., which Supabase rejects with
 * "Invalid path specified in request URL".
 */
export function supabaseEnv() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )?.trim();

  if (!rawUrl || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy .env.local.example to .env.local and fill it in.",
    );
  }

  let url: string;
  try {
    url = new URL(rawUrl).origin;
  } catch {
    throw new Error(
      `NEXT_PUBLIC_SUPABASE_URL is not a valid URL: "${rawUrl}". It should look like https://<project-ref>.supabase.co`,
    );
  }

  if (url !== rawUrl.replace(/\/+$/, "") && process.env.NODE_ENV !== "production") {
    console.warn(
      `[supabase] NEXT_PUBLIC_SUPABASE_URL should be just the project URL. Using "${url}" instead of "${rawUrl}".`,
    );
  }

  return { url, key };
}
