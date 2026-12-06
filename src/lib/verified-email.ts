/**
 * Resolve the caller's verified email from the user record.
 *
 * The GoTrue JWT never carries a verified-email claim (proven live by the
 * 2026-11-25 release gate: customer-a's token claims are iss, sub, aud,
 * exp, iat, email, phone, app_metadata, user_metadata, role, aal, amr,
 * session_id, is_anonymous — no verified-email claim), and both auth
 * middlewares set `context.claims` from `getClaims` verbatim, so reading
 * verification from the JWT is always false. The authoritative source is
 * the user record: `email_confirmed_at` is set when the user confirms
 * their email. Resolve it with `supabase.auth.getUser()` on the request's
 * user client (the token is already validated by the middleware).
 *
 * Fail-closed: any failure to fetch the user (error, no user) returns
 * `emailVerified: false` with the claims email as fallback. Callers gate
 * their email branch on `emailVerified`, so a failed lookup only skips
 * the email branch — it never grants access and never throws on a read
 * path. Mutations that depend on it (bind backfill, booking-time
 * auto-link) simply retry on the next verified login.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type VerifiedEmail = {
  email: string | null;
  emailVerified: boolean;
};

export async function resolveVerifiedEmail(
  supabase: SupabaseClient<Database>,
  claimsEmail?: string | null,
): Promise<VerifiedEmail> {
  const fallbackEmail =
    typeof claimsEmail === "string" && claimsEmail.length > 0 ? claimsEmail : null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) return { email: fallbackEmail, emailVerified: false };
    const user = data.user;
    const email =
      typeof user.email === "string" && user.email.length > 0 ? user.email : fallbackEmail;
    return { email, emailVerified: user.email_confirmed_at != null };
  } catch {
    return { email: fallbackEmail, emailVerified: false };
  }
}
