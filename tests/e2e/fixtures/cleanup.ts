/**
 * Shared cleanup helpers for e2e tests.
 *
 * Specs that create transient rows (bookings, leads, form submissions, etc.)
 * should tag them with a unique marker and pass that marker to
 * `cleanupByMarker` from an `afterAll` hook so test artifacts don't
 * accumulate across CI runs and cause flaky dependent assertions.
 *
 * Usage:
 *   const MARKER = `e2e-${Date.now()}`;
 *   test.afterAll(() => cleanupByMarker(MARKER));
 *
 * The marker must appear in a column the table allows the service role to
 * filter on (we standardize on `notes` for bookings and `metadata->>e2e`
 * for everything else).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function hasServiceRole(): boolean {
  return Boolean(URL && SERVICE_KEY);
}

function admin(): SupabaseClient {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY not set");
  return createClient(URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

export interface CleanupTargets {
  bookingsByNotes?: string;
  formSubmissionsByMarker?: string;
  marketingLeadsByEmail?: string;
  customerEmails?: string[];
}

/** Remove rows tagged with the given marker(s). Safe to call multiple times. */
export async function cleanupTargets(t: CleanupTargets): Promise<void> {
  if (!hasServiceRole()) return; // local dev without service key: best-effort skip
  const sb = admin();

  if (t.bookingsByNotes) {
    await sb.from("bookings").delete().ilike("notes", `%${t.bookingsByNotes}%`);
  }
  if (t.formSubmissionsByMarker) {
    await sb
      .from("form_submissions")
      .delete()
      .filter("data->>e2e_marker", "eq", t.formSubmissionsByMarker);
  }
  if (t.marketingLeadsByEmail) {
    await sb.from("marketing_leads").delete().eq("email", t.marketingLeadsByEmail);
  }
  if (t.customerEmails?.length) {
    await sb.from("customer_accounts").delete().in("email", t.customerEmails);
  }
}

/** Convenience: cleanup any row created with a single marker prefix. */
export async function cleanupByMarker(marker: string): Promise<void> {
  await cleanupTargets({
    bookingsByNotes: marker,
    formSubmissionsByMarker: marker,
  });
}
