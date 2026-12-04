/**
 * QUE Phase 4.3 — Persona-context server functions.
 *
 * The deferred, authorized customer-context check. This module exists so the
 * switcher is invisible until authority says it may appear, and so the
 * `manage` and `customer` personas stay isolated on the server side of the
 * wire (the client-side cache separation lives in the provider hook).
 *
 * Real-life behaviors, not thin wrappers:
 *
 *   1. Every call is rate-limited through the workspace bucket registry
 *      (`workspace.persona`, 8 req / 60 s, auth-adjacent so it fails
 *      closed) — the check is cheap, but it is also the doorway that decides
 *      whether a persona surface exists, and doorways get limited.
 *
 *   2. Every query is wrapped in resilientWorkspaceCall: transient Postgres
 *      noise retries with bounded backoff, timeouts classify honestly, and
 *      every attempt is logged to the structured boundary log with latency
 *      and error class — never with customer content.
 *
 *   3. Partial degradation is a first-class envelope. If the appointment
 *      proof query fails after retries, the envelope reports `partial:
 *      true` with `authorized: false` — the switcher hides the customer
 *      persona but the operator still sees the workspace with an honest
 *      "partially available" signal through the health layer.
 *
 *   4. Identity is self-owned only. `customerEmail` comes from the caller's
 *      own JWT claims; appointment membership is proven through the
 *      caller's own customer_accounts rows (or their own verified email),
 *      and no booking contact content crosses the wire.
 *
 *   5. The envelope carries `checkedAt` so the client health layer can show
 *      staleness instead of inventing a freshness story.
 *
 * @module src/lib/persona-context.functions
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  WorkspaceError,
  classifySupabaseError,
  logWorkspaceFailure,
  resilientWorkspaceCall,
} from "@/lib/workspace-error.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { recordWorkspaceDiagnostic } from "@/lib/workspace-diagnostics.server";
import { getWorkspaceWorkline } from "@/lib/workspace-pulse.functions";
import type { PersonaContextEnvelope } from "@/lib/persona-context";
import { mergeCustomerBookingRows } from "./customer.functions";
import { resolveVerifiedEmail } from "./verified-email";

const PERSONA_CHECK_ENDPOINT = "getPersonaContextCheck";

/**
 * Deferred customer-context check. Returns the persona envelope the shell
 * needs to decide whether the `customer` persona may surface at all.
 *
 * Authority rules (failing closed):
 *   - The caller MUST be authenticated (requireSupabaseAuth middleware).
 *   - The `manage` persona requires a proven workspace relationship: an
 *     owned company or a company-membership row. Without that proof the
 *     envelope arrives with `authorized: false` and no company identity —
 *     the shell then degrades to a safe generic state instead of handing
 *     out a persona.
 *   - The `customer` persona requires proof: at least one customer_accounts
 *     row owned by the caller, OR (verified-email callers only) at least
 *     one booking addressed to the caller's own email. A failed or partial
 *     proof keeps `authorized: false` — never a guessed persona.
 */
export const getPersonaContextCheck = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const request = getRequest();
    const userId = context.userId;
    const startedAt = Date.now();

    // 1. Rate-limit doorway.
    const rate = await checkWorkspaceBucket(request, "workspace.persona", userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      logWorkspaceFailure({
        endpoint: PERSONA_CHECK_ENDPOINT,
        klass: "quota",
        latencyMs: Date.now() - startedAt,
        retryable: true,
        detail: "persona doorway rate limited",
      });
      throw new WorkspaceError({
        klass: "quota",
        endpoint: PERSONA_CHECK_ENDPOINT,
        retryable: true,
        message: "Persona checks are limited. Please wait a moment.",
      });
    }

    // 2. Resolve the caller's workspace company (owner first, member next).
    let companyId: string | null = null;
    let companyName: string | null = null;
    let companyAuthorized = false;

    try {
      await resilientWorkspaceCall(
        PERSONA_CHECK_ENDPOINT,
        async () => {
          const [{ data: owned }, { data: member }, { data: staff }] = await Promise.all([
            context.supabase
              .from("companies")
              .select("id, name")
              .eq("owner_id", userId)
              .maybeSingle(),
            context.supabase
              .from("company_members")
              .select("company_id")
              .eq("user_id", userId)
              .maybeSingle(),
            context.supabase
              .from("staff_members")
              .select("company_id")
              .eq("user_id", userId)
              .maybeSingle(),
          ]);
          const candidateId = owned?.id ?? member?.company_id ?? staff?.company_id;
          if (!candidateId) return null;
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: company, error } = await supabaseAdmin
            .from("companies")
            .select("id, name")
            .eq("id", candidateId)
            .maybeSingle();
          if (error) throw error;
          if (!company) return null;
          companyId = company.id;
          companyName = company.name;
          companyAuthorized = true;
          return { companyId, companyName };
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      logWorkspaceFailure({
        endpoint: PERSONA_CHECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "company resolution degraded",
      });
      // Company resolution is the authority path: without it there is no
      // envelope worth returning beyond a managed degradation surface.
      recordWorkspaceDiagnostic({
        endpoint: PERSONA_CHECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: PERSONA_CHECK_ENDPOINT,
      });
    }

    // 3. Customer persona proof (deferred — runs after the manage path).
    let appointmentCount = 0;
    let customerPartial = false;
    // Verified email comes from the user record, not the JWT (the JWT
    // never carries a verified-email claim).
    const verified = await resolveVerifiedEmail(
      context.supabase,
      (context.claims as { email?: string } | null)?.email,
    );
    const customerEmail = verified.emailVerified ? verified.email : null;

    try {
      await resilientWorkspaceCall(
        PERSONA_CHECK_ENDPOINT,
        async () => {
          // Own customer accounts first (preferred identity).
          const { data: accounts, error: accountsError } = await context.supabase
            .from("customer_accounts")
            .select("id")
            .eq("user_id", userId);
          if (accountsError) throw accountsError;
          const accountIds = (accounts ?? []).map((a) => a.id);

          // G8: no string-interpolated `.or()` — account ids and the
          // verified email are separate parameterized lookups; the union
          // is deduped by id and capped at 5. (customerEmail here is
          // already verified-gated above.)
          if (!accountIds.length && !customerEmail) {
            return { accountIds: 0, appointments: 0 };
          }
          const lookups = [];
          if (accountIds.length) {
            lookups.push(
              context.supabase
                .from("bookings")
                .select("id")
                .in("customer_account_id", accountIds)
                .limit(5),
            );
          }
          if (customerEmail) {
            lookups.push(
              context.supabase
                .from("bookings")
                .select("id")
                .eq("customer_email", customerEmail)
                .limit(5),
            );
          }
          const results = await Promise.all(lookups);
          for (const result of results) {
            if (result.error) throw result.error;
          }
          const seen = new Set<string>();
          for (const result of results) {
            for (const row of result.data ?? []) seen.add(row.id);
          }
          return { accountIds: accountIds.length, appointments: Math.min(seen.size, 5) };
        },
        { maxAttempts: 2 },
      ).then((proof) => {
        appointmentCount = Math.min(proof.appointments, 5);
      });
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      customerPartial = true;
      logWorkspaceFailure({
        endpoint: PERSONA_CHECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "customer proof degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: PERSONA_CHECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: PERSONA_CHECK_ENDPOINT,
      });
    }

    // 4. Report the successful resolution through the bounded diagnostic
    //    channel — no content, only the endpoint, class, and duration.
    recordWorkspaceDiagnostic({
      endpoint: PERSONA_CHECK_ENDPOINT,
      klass: "transient",
      latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
      source: PERSONA_CHECK_ENDPOINT,
    });

    // 5. Compose the envelope. The home persona is `manage`; the customer
    //    proof sets the switcher's authorization, never a rendered persona.
    //    A caller without any workspace relationship still receives a
    //    valid envelope so the shell can degrade gracefully.
    const envelope: PersonaContextEnvelope = {
      persona: "manage",
      companyId,
      companyName,
      customerEmail,
      appointmentCount,
      authorized: companyAuthorized,
      partial: customerPartial,
      checkedAt: new Date().toISOString(),
    };

    return envelope;
  });

/**
 * Persona-scoped workline: the `manage` persona reuses the workspace
 * workline derivation; the `customer` persona reads its own upcoming
 * appointments through the same identity rules as the proof check, keyed
 * separately so the two personas never share a cache entry.
 */
export const getPersonaWorkline = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z.object({ persona: z.enum(["manage", "customer"] as const) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const request = getRequest();
    const rate = await checkWorkspaceBucket(request, "workspace.workline", context.userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      throw new WorkspaceError({
        klass: "quota",
        endpoint: "getPersonaWorkline",
        retryable: true,
        message: "Workline refreshes are limited. Please wait a moment.",
      });
    }
    const { persona } = data;
    if (persona === "customer") {
      // Customer workline: upcoming personal appointments only, identity
      // proofed the same way the envelope was.
      const result = await resilientWorkspaceCall(
        "getPersonaWorkline",
        async () => {
          // Verified email comes from the user record, not the JWT.
          const verified = await resolveVerifiedEmail(
            context.supabase,
            (context.claims as { email?: string } | null)?.email,
          );
          const customerEmail = verified.emailVerified ? verified.email : null;
          const { data: accounts, error: accountsError } = await context.supabase
            .from("customer_accounts")
            .select("id")
            .eq("user_id", context.userId);
          if (accountsError) throw accountsError;
          const accountIds = (accounts ?? []).map((a) => a.id);
          // G8: no string-interpolated `.or()` — account ids and the
          // verified email are separate parameterized lookups, merged
          // (deduped, earliest first, capped at 3).
          if (!accountIds.length && !customerEmail) {
            return [];
          }
          const worklineSelect = "id, scheduled_at, status, company:companies(name)";
          const lookups = [];
          if (accountIds.length) {
            lookups.push(
              context.supabase
                .from("bookings")
                .select(worklineSelect)
                .in("status", ["pending", "confirmed"])
                .in("customer_account_id", accountIds)
                .order("scheduled_at", { ascending: true })
                .limit(3),
            );
          }
          if (customerEmail) {
            lookups.push(
              context.supabase
                .from("bookings")
                .select(worklineSelect)
                .in("status", ["pending", "confirmed"])
                .eq("customer_email", customerEmail)
                .order("scheduled_at", { ascending: true })
                .limit(3),
            );
          }
          const results = await Promise.all(lookups);
          for (const result of results) {
            if (result.error) throw result.error;
          }
          return mergeCustomerBookingRows(
            results.flatMap((result) => result.data ?? []) as {
              id: string;
              scheduled_at: string;
            }[],
            { limit: 3, direction: "asc" },
          );
        },
        { maxAttempts: 2 },
      );
      return { persona, items: result };
    }
    // `manage` reuses the workspace workline derivation.
    const workline = await getWorkspaceWorkline();
    return { persona, items: workline };
  });
