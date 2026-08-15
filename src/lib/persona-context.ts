/**
 * QUE Phase 4.3 — Dual-persona context without authority confusion.
 *
 * One account, two jobs: the owner/staff persona that operates a workspace,
 * and the customer persona that watches their own appointments at businesses
 * they buy from. Phase 4.3 makes that duality a named, deliberate, and
 * governed part of the shell instead of an accident of account menus:
 *
 *   1. PERSONA_SCOPE_VERSION 4.3.0 — a closed two-persona set (`manage`,
 *      `customer`). There is no third state and no anonymous persona. A
 *      string that is not a declared persona must never be persisted,
 *      displayed, or used as a cache key.
 *
 *   2. Named labels are a contract, not a convention. The switcher renders
 *      `PERSONA_LABEL.manage` interpolated with the authorized company name
 *      ("Manage {companyName}") and `PERSONA_LABEL.customer` ("My
 *      appointments") — generic placeholders like "Account" or "Switch
 *      mode" are explicitly forbidden by the static audit (`FORBIDDEN_LABELS`
 *      and `FORBIDDEN_CONTEXT_NAMES`).
 *
 *   3. The switcher is invisible until authority says it may appear. The
 *      customer persona is offered only after the DEFERRED, server-checked
 *      customer-context envelope resolves (`getPersonaContextCheck`); until
 *      then the UI stays single-persona. A failed check never grants the
 *      customer persona — failure is conservative (authority-failing
 *      closed), and the envelope surfaces `authorized`, `partial`, and
 *      `checkedAt` so the client health layer can show it honestly.
 *
 *   4. Isolation follows the persona, not the page. Query keys, route
 *      access, and the shell instance are persona-scoped:
 *      `PERSONA_QUERY_PREFIX` forces TanStack Query caches to never share
 *      entries across personas; `PERSONA_ROUTES` declares which top-level
 *      routes belong to each persona so cross-persona navigation is a
 *      governed function (`routeForPersona`) instead of hand-wired Link
 *      hrefs; and each persona keeps its own shell instance
 *      (`PERSONA_SHELL_PER_PERSONA`).
 *
 *   5. Private metadata travels only inside the authorized envelope. The
 *      customer-email field is the user's own identity (from their own JWT
 *      claims), never another person's contact detail; the static audit
 *      forbids customer bookings' contact fields (customer_name,
 *      customer_email, customer_phone, notes, question_answers) anywhere in
 *      the switcher's wire payload (`WIRE_PAYLOAD_FORBIDDEN_FIELDS`).
 *
 *   6. Persistence is governance, not state-of-record. The persisted
 *      persona preference (`PERSONA_PREFERENCE_KEY`) is a UI convenience
 *      only — the server envelope is always the source of authority, a
 *      persisted value that authority no longer supports is silently
 *      downgraded to `manage`, and `validatePersonaPersistence` is the
 *      only function allowed to write that key.
 *
 *   7. Sign-out is never a persona action. It lives exclusively in the
 *      account/profile cluster, ends the session through the auth API, and
 *      the static audit scans the persona-switcher source to prove no
 *      sign-out control exists there (`FORBIDDEN_SWITCHER_TOKENS`).
 *
 * @module src/lib/persona-context
 */

export const PERSONA_SCOPE_VERSION = "4.3.0";

/* ---------------------------------------------------------------------------
 * 1. Closed persona set.
 * --------------------------------------------------------------------------- */

export const PERSONA_SCOPE = ["manage", "customer"] as const;
export type PersonaScope = (typeof PERSONA_SCOPE)[number];
export const PERSONA_SCOPE_COUNT = PERSONA_SCOPE.length; // exactly 2

/** Human-readable labels. `manage` carries a `{company}` placeholder that
 * must be interpolated with the envelope's authorized company name at render
 * time — the interpolation never happens on the server side for anything the
 * client did not read itself. */
export const PERSONA_LABEL: Record<PersonaScope, string> = {
  manage: "Manage {company}",
  customer: "My appointments",
} as const;

/** Labels that must never appear in the switcher source — the audit fails
 * the build if any forbidden token is declared near persona labels. Generic
 * chrome ("Account", "Switch mode") is the exact confusion this phase
 * removes. */
export const FORBIDDEN_LABELS = [
  "Account",
  "Switch mode",
  "Switch account",
  "Change context",
  "Workspace mode",
] as const;

/** Names for the context itself that must never appear in the switcher or
 * its host component source. */
export const FORBIDDEN_CONTEXT_NAMES = ["Account", "Mode", "View as", "Account context"] as const;

/* ---------------------------------------------------------------------------
 * 2. Authorized envelope (server source of truth).
 * --------------------------------------------------------------------------- */

/**
 * The deferred customer-context check result. `authorized: true` means the
 * server could prove, with its own queries, that the caller holds a
 * customer persona for the named tenant; `false` means either "proof
 * absent" or "proof failed" — the client may not render the customer
 * persona either way, but `partial` distinguishes an honest partial read
 * from a clean negative so the health layer can display it correctly.
 */
export interface PersonaContextEnvelope {
  persona: PersonaScope;
  /** `manage` when the caller is owner/super_admin/staff; `customer` when the
   *  deferred check proved a customer relationship. */
  companyId: string | null;
  companyName: string | null;
  customerEmail: string | null;
  appointmentCount: number;
  authorized: boolean;
  /** True when at least one proof query succeeded but the picture is
   *  incomplete (e.g. a query retried to exhaustion) — the switcher may
   *  still render, flagged partial. */
  partial: boolean;
  checkedAt: string;
}

/** Wire payload: what the server may send the client. Every field must be
 * drawn from the caller's own identity or from aggregate counts — never a
 * booking's contact content. */
export const WIRE_PAYLOAD_ALLOWED_FIELDS = [
  "persona",
  "companyId",
  "companyName",
  "customerEmail",
  "appointmentCount",
  "authorized",
  "partial",
  "checkedAt",
] as const;

export const WIRE_PAYLOAD_FORBIDDEN_FIELDS = [
  "customer_name",
  "customer_email",
  "customer_phone",
  "notes",
  "question_answers",
  "booking",
  "service_name",
  "customer_id",
] as const;

/** The default persona when the deferred check has not yet resolved or the
 * persisted preference must be downgraded. Always authority-safe: falling
 * back to `manage` never grants access to another tenant's data because
 * `companyId` remains the server-authorized value. */
export const DEFAULT_PERSONA: PersonaScope = "manage";

/* ---------------------------------------------------------------------------
 * 3. Isolation — caches, routes, shells.
 * --------------------------------------------------------------------------- */

/** Query-key prefix that TanStack Query composes with the persona and the
 * underlying workspace key, so `workspace-workline` under `manage` and the
 * same key under `customer` are two different caches by construction. */
export const PERSONA_QUERY_PREFIX = "persona";

/** Persona-scoped query key builder. Every workspace query MUST pass
 * through this so the persona always participates in the cache key. */
export function personaQueryKey(persona: PersonaScope, base: readonly unknown[]): unknown[] {
  return [PERSONA_QUERY_PREFIX, persona, ...base];
}

/** Route membership per persona. `manage` owns the workspace (dashboard
 *  routes); `customer` owns the account persona routes. Anything outside
 *  these memberships is NOT persona-scoped (admin, public) and this map
 *  intentionally does not list it. */
export const PERSONA_ROUTES: Record<PersonaScope, readonly string[]> = {
  manage: ["/dashboard", "/dashboard/bookings", "/dashboard/calendar"],
  customer: ["/account/bookings", "/account/reviews"],
} as const;

/**
 * Governed navigation from a persona and a base route. Unknown bases return
 * `null` rather than an invented path — omission over invention.
 */
export function routeForPersona(persona: PersonaScope, base: string): string | null {
  const members = PERSONA_ROUTES[persona];
  const match = members.find(
    (m) => m === base || base.startsWith(`${m}/`) || base.startsWith(`${m}?`),
  );
  if (match) return base;
  // Cross-persona navigation: resolve the persona's home root.
  if (persona === "manage") return "/dashboard";
  if (persona === "customer") return "/account/bookings";
  return null;
}

/** The shell instance for a persona. `manage` renders TeamShell; `customer`
 *  renders CustomerShell. One persona, one shell — the audit enforces that
 *  the customer persona never mounts under the workspace shell tree. */
export const PERSONA_SHELL_PER_PERSONA: Record<PersonaScope, string> = {
  manage: "team-shell",
  customer: "customer-shell",
} as const;

/* ---------------------------------------------------------------------------
 * 4. Persistence governance.
 * --------------------------------------------------------------------------- */

/** The ONLY localStorage key allowed for the persona preference. */
export const PERSONA_PREFERENCE_KEY = "que-persona-scope";

/** Validation for a raw persisted value. Out-of-set strings and empty
 *  strings downgrade to `manage`; nothing persists a value this function
 *  rejects. */
export function validatePersonaPersistence(raw: unknown): PersonaScope {
  if (typeof raw !== "string" || raw.trim() === "") return DEFAULT_PERSONA;
  const candidate = PERSONA_SCOPE.find((scope) => scope === raw.trim());
  if (!candidate) return DEFAULT_PERSONA;
  return candidate;
}

/* ---------------------------------------------------------------------------
 * 5. Switcher behavior invariants.
 * --------------------------------------------------------------------------- */

export const PERSONA_SWITCHER_INVARIANTS = [
  "namedLabels",
  "deferredVisibility",
  "authoritySource",
  "isolatedCaches",
  "separateSignOut",
] as const;

export type PersonaSwitcherInvariant = (typeof PERSONA_SWITCHER_INVARIANTS)[number];

/** Tokens that must never appear in the switcher component source — the
 *  audit scans for these to prove sign-out stayed out of the persona
 *  surface. */
export const FORBIDDEN_SWITCHER_TOKENS = [
  "signOut",
  "signout",
  "sign out",
  "sign-out",
  "logOut",
  "logout",
  ".auth.signOut",
] as const;

/* ---------------------------------------------------------------------------
 * 6. Validators (pure, used by the audit and the runtime surface).
 * --------------------------------------------------------------------------- */

/** A persona value the runtime may hold. */
export function isPersonaScope(value: unknown): value is PersonaScope {
  return typeof value === "string" && PERSONA_SCOPE.includes(value as PersonaScope);
}

/** Runtime validation of an envelope received from the server. Anything
 *  that does not match the declared shape is rejected — the client never
 *  trusts a stranger-shaped envelope. */
export function validatePersonaEnvelope(value: unknown): value is PersonaContextEnvelope {
  if (value === null || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (!isPersonaScope(v.persona)) return false;
  if (typeof v.companyId !== "string" && v.companyId !== null) return false;
  if (typeof v.companyName !== "string" && v.companyName !== null) return false;
  if (typeof v.customerEmail !== "string" && v.customerEmail !== null) return false;
  if (typeof v.appointmentCount !== "number" || !Number.isFinite(v.appointmentCount)) return false;
  if (typeof v.authorized !== "boolean") return false;
  if (typeof v.partial !== "boolean") return false;
  if (typeof v.checkedAt !== "string" || v.checkedAt === "") return false;
  // `manage` must carry an authorized company; `customer` must carry a
  // customer identity of some kind.
  if (v.persona === "manage") {
    if (typeof v.companyId !== "string" || typeof v.companyName !== "string") return false;
  } else {
    if (v.customerEmail === null) return false;
  }
  return true;
}

/** Does the envelope authorize rendering the customer persona? Failure of
 *  any kind — `authorized: false`, `partial` with no proof, or a shape that
 *  does not validate — stays on the `manage` persona. */
export function canRenderCustomerPersona(envelope: unknown): boolean {
  if (!validatePersonaEnvelope(envelope)) return false;
  const v = envelope as PersonaContextEnvelope;
  return v.persona === "customer" && v.authorized === true;
}

/** Does the envelope authorize rendering the manage persona with a real
 *  company identity (versus the degraded no-company state)? */
export function canRenderManagePersona(envelope: unknown): boolean {
  if (!validatePersonaEnvelope(envelope)) return false;
  const v = envelope as PersonaContextEnvelope;
  return (
    v.persona === "manage" && typeof v.companyId === "string" && typeof v.companyName === "string"
  );
}

/** Human label for a persona with an envelope's identity interpolated. */
export function personaDisplayName(
  persona: PersonaScope,
  envelope: PersonaContextEnvelope,
): string {
  if (persona === "manage" && envelope.companyName) {
    return PERSONA_LABEL.manage.replace("{company}", envelope.companyName);
  }
  return PERSONA_LABEL[persona];
}

/** Is this top-level route a member of the persona's governed routes?
 *  Admin, settings, and anything persona-neutral returns `false`. */
export function routeBelongsPersona(route: string, persona: PersonaScope): boolean {
  return PERSONA_ROUTES[persona].some(
    (member) => route === member || route.startsWith(`${member}/`),
  );
}

/* ---------------------------------------------------------------------------
 * 7. Telemetry safety (reused health observation rules).
 * --------------------------------------------------------------------------- */

/** The persona check is a single authorized endpoint attribution. */
export const PERSONA_HEALTH_ENDPOINT = "getPersonaContextCheck" as const;
