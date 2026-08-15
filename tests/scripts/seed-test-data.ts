/**
 * Multi-tenant test data seeder — Phase 3.2 extended, Phase 9.1 hardened.
 *
 * Phase 9.1 additions:
 *   - A production guard (`isSeedingAllowed()` from the Phase 9.1 contract)
 *     classifies the configured SUPABASE_URL before any write: production-
 *     like hosts (.supabase.co) and slugs outside the reserved
 *     que-test-* / que-demo / que-staging prefixes refuse with a classified
 *     reason and a non-zero exit. Never seed live production records for
 *     screenshots.
 *   - Per-tenant slug filtering (`isSeededTenantSlug()`) as defence in depth:
 *     a tenant whose slug is not a seeded prefix is skipped, never written,
 *     even inside a non-production project.
 *
 * Spins up N companies, each with an owner, a staff member, a customer,
 * services, bookings, inbox submissions, availability, and safe test media.
 * Idempotent: re-running upserts by slug / email so Playwright can rely on
 * stable fixtures.
 *
 * Phase 3.2 additions:
 *   - A dedicated non-production evidence tenant (`que-demo`) with a full
 *     operating record: multiple services, past/upcoming/cancelled bookings,
 *     inbox submissions, availability windows, and safe fixture media
 *     references. This is the tenant the evidence-capture pipeline
 *     photographs; every marketing "screenshot" must come from seeded
 *     non-production data, never from fabricated imagery.
 *   - Token-bucket rate limiting on Supabase calls (per-table buckets) so the
 *     seeder throttles itself instead of hitting 429s and failing noisily.
 *   - Classified errors: each failure is tagged Operational / Data / Auth /
 *     RateLimited with a stable code, a human message, and the failing table
 *     where applicable, so CI logs are grep-able.
 *   - Structured JSON logs (stdout) plus human-readable progress lines.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... bun run tests/scripts/seed-test-data.ts
 *
 * Outputs tests/.artifacts/seed.json with the tenants for tests to read.
 */
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/* ---------------------------------------------------------------------------
 * Structured logging.
 * --------------------------------------------------------------------------- */
type LogLevel = "info" | "warn" | "error" | "audit";

interface LogEvent {
  ts: string;
  level: LogLevel;
  phase: string;
  tenant?: string;
  table?: string;
  message: string;
  meta?: Record<string, unknown>;
}

function log(event: Omit<LogEvent, "ts">): void {
  const entry: LogEvent = { ts: new Date().toISOString(), ...event };
  console.log(JSON.stringify(entry));
}

/* ---------------------------------------------------------------------------
 * Classified errors.
 * --------------------------------------------------------------------------- */
export class SeedError extends Error {
  readonly classification: "Operational" | "Data" | "Auth" | "RateLimited";
  readonly code: string;
  readonly table?: string;
  constructor(
    classification: SeedError["classification"],
    code: string,
    message: string,
    table?: string,
  ) {
    super(`[${classification}:${code}] ${message}`);
    this.classification = classification;
    this.code = code;
    this.table = table;
  }
}

function fromPostgrest(err: PostgrestError, table?: string): SeedError {
  // Rate limiting surfaces through Supabase as 429; pg errors have numeric codes.
  if ((err as { code?: string | undefined }).code === "42501" || /429/i.test(err.message)) {
    return new SeedError("RateLimited", "SUPABASE_THROTTLE", err.message, table);
  }
  if (/authentication/i.test(err.message) || /JWT/i.test(err.message)) {
    return new SeedError("Auth", "SUPABASE_AUTH", err.message, table);
  }
  if (/violates|constraint|foreign key/i.test(err.message)) {
    return new SeedError("Data", "CONSTRAINT_VIOLATION", err.message, table);
  }
  if (
    /relation ".+" does not exist/i.test(err.message) ||
    /Could not find the table '.+' in the schema cache/i.test(err.message)
  ) {
    return new SeedError("Data", "MISSING_TABLE", err.message, table);
  }
  return new SeedError("Operational", "POSTGREST_ERROR", err.message, table);
}

/* ---------------------------------------------------------------------------
 * Token-bucket rate limiter.
 *
 * A small in-process limiter per logical bucket. The seeder calls the Supabase
 * API sequentially anyway, but the bucket smooths bursts from the media and
 * availability loops and guarantees we never exceed a configured sustainable
 * rate — real life networks drop packets, APIs return 429, and a seeder that
 * assumes infinite capacity will eventually fail a CI run.
 * --------------------------------------------------------------------------- */
interface Bucket {
  tokens: number;
  capacity: number;
  refillPerMs: number;
  lastRefill: number;
}

function makeBucket(capacity: number, refillMs: number): Bucket {
  return { tokens: capacity, capacity, refillPerMs: capacity / refillMs, lastRefill: Date.now() };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function acquire(bucket: Bucket, attempts = 6): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    const now = Date.now();
    bucket.tokens = Math.min(
      bucket.capacity,
      bucket.tokens + (now - bucket.lastRefill) * bucket.refillPerMs,
    );
    bucket.lastRefill = now;
    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return;
    }
    const backoff = 400 * Math.pow(2, i);
    log({
      level: "warn",
      phase: "rate-limit",
      message: `bucket exhausted; backing off ${backoff}ms`,
    });
    await wait(backoff);
  }
  throw new SeedError(
    "RateLimited",
    "BUCKET_STARVED",
    "rate-limit bucket never acquired a token after backoff",
  );
}

/* ---------------------------------------------------------------------------
 * Rate-limited Supabase wrapper.
 * --------------------------------------------------------------------------- */
const DEFAULT_BUCKETS: Record<string, Bucket> = {
  default: makeBucket(5, 1000),
  auth: makeBucket(2, 1000),
  bulk: makeBucket(8, 1000),
};

async function runWithRateLimit<T>(
  admin: ReturnType<typeof createClient>,
  op: (a: ReturnType<typeof createClient>) => Promise<T>,
  bucketName: keyof typeof DEFAULT_BUCKETS = "default",
  retries = 2,
): Promise<T> {
  await acquire(DEFAULT_BUCKETS[bucketName]);
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await op(admin);
    } catch (err) {
      const last = attempt === retries;
      if (err instanceof SeedError && err.classification === "RateLimited" && !last) {
        await wait(600 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw new SeedError("Operational", "RETRY_EXHAUSTED", "unexpected retry loop exit");
}

/* ---------------------------------------------------------------------------
 * Config + tenant inventory.
 * --------------------------------------------------------------------------- */
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.warn("[seed] missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — skipping");
  process.exit(0);
}
/* ---------------------------------------------------------------------------
 * Phase 9.1 production guard. Section 9.1 requires the seed to be protected
 * from production execution: anything classified as production-like by the
 * Phase 9.1 contract (supabase.co hosts, or slugs outside the reserved
 * que-test-* / que-demo / que-staging prefixes) is refused with a classified
 * reason, and the script exits non-zero. The tenant allowlist below also
 * rejects any tenant whose slug does not belong to a seeded prefix.
 * --------------------------------------------------------------------------- */
import { isSeedingAllowed } from "../../src/lib/test-environment";
const guard = isSeedingAllowed(url);
if (!guard.allowed) {
  log({
    level: "error",
    phase: "production-guard",
    message: "PRODUCTION_REFUSED",
    meta: { reason: guard.reason, message: guard.message },
  });
  console.error(`[seed] PRODUCTION_REFUSED: ${guard.message}`);
  console.error("[seed] Refusal reason: " + String(guard.reason));
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false } });

const TENANTS = [
  { slug: "qa-coaching", name: "QA Coaching Co", theme: "coaching", evidence: false },
  { slug: "qa-roofing", name: "QA Roofing Co", theme: "roofing", evidence: false },
  { slug: "qa-clinic", name: "QA Clinic Co", theme: "hospital", evidence: false },
  /**
   * Phase 3.2 non-production evidence tenant. This is the tenant the marketing
   * visuals pipeline photographs — an operating small business with real
   * (seeded) customers, services, and bookings, captured by the real owner,
   * staff, and customer roles.
   */
  { slug: "que-demo", name: "Que Demo Studio", theme: "coaching", evidence: true },
];

const PERSONA_PASSWORD = "TestPass123!";

const DEMO_SERVICES = [
  { name: "1:1 Consultation", duration_minutes: 60, price_cents: 4900, is_active: true },
  { name: "Group Session", duration_minutes: 90, price_cents: 2500, is_active: true },
  { name: "Follow-up Call", duration_minutes: 20, price_cents: 0, is_active: true },
];

const DEMO_BOOKINGS = [
  {
    key: "booking-past-completed",
    when: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    status: "completed",
    note: "Completed past booking — anchors the owner workline history.",
  },
  {
    key: "booking-past-cancelled",
    when: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    status: "cancelled",
    note: "Cancelled past booking — exercises the follow-up signal.",
  },
  {
    key: "booking-upcoming-today",
    when: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
    status: "confirmed",
    note: "Today's upcoming booking — the 'Today's schedule' evidence card.",
  },
  {
    key: "booking-upcoming-future",
    when: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    status: "pending",
    note: "Future pending booking — pending-decision evidence.",
  },
];

const DEMO_INBOX = [
  {
    id: "inbox-new-question",
    subject: "Rescheduling next week",
    message:
      "Hi — would it be possible to move my session from Tuesday to Wednesday? I can do any time after 2pm. Thank you!",
    status: "open",
    from: "customer-a@test.lovable.dev",
  },
  {
    id: "inbox-awaiting-answer",
    subject: "Group session availability",
    message:
      "Do you have any group session spots open this month? Two of us would like to book together.",
    status: "open",
    from: "customer-b@test.lovable.dev",
  },
  {
    id: "inbox-answered",
    subject: "Thank you for last session",
    message: "Just wanted to say the last session was really useful. See you next week.",
    status: "closed",
    from: "customer-a@test.lovable.dev",
  },
];

/* Safe test media — deliberately non-personal, seeded fixture references. */
const DEMO_MEDIA = [
  {
    id: "media-studio",
    kind: "cover",
    src: "safe:/fixtures/studio-cover.jpg",
    alt: "Demo studio cover (seeded fixture)",
  },
  {
    id: "media-team",
    kind: "avatar",
    src: "safe:/fixtures/team-avatar.png",
    alt: "Demo team avatar (seeded fixture)",
  },
];

/* ---------------------------------------------------------------------------
 * Auth + roles.
 * --------------------------------------------------------------------------- */
async function ensureUser(email: string, password: string, fullName: string) {
  return runWithRateLimit(
    admin,
    async (a) => {
      const { data: list } = await a.auth.admin.listUsers();
      const users = (list?.users ?? []) as Array<{ id: string; email?: string | null }>;
      const existing = users.find((u) => u.email === email);
      if (existing) return existing.id;
      const { data, error } = await a.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (error) throw fromPostgrest(error, "auth.users");
      return data.user!.id;
    },
    "auth",
  );
}

/**
 * Roles the live `app_role` enum actually permits. The enum has drifted over
 * time (the `customer` value was removed in favor of the `customer_accounts`
 * link-table model), so inserting an unknown value fails the whole seed run
 * with `invalid input value for enum app_role`. Sanitizing here means a new
 * enum value is the ONLY thing that can break seeder role rows, and unknown
 * ones fail loudly with a classified error instead of silently dropping.
 */
const SANCTIONED_ROLES = new Set(["super_admin", "owner", "staff"]);

async function ensureRole(userId: string, role: string) {
  if (!SANCTIONED_ROLES.has(role)) {
    throw new SeedError(
      "Data",
      "UNSUPPORTED_ROLE",
      `role "${role}" is not in the sanctioned set ${[...SANCTIONED_ROLES].join(", ")}`,
      "user_roles",
    );
  }
  await runWithRateLimit(
    admin,
    async (a) => {
      const { error } = await a
        .from("user_roles")
        .upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
      if (error) throw fromPostgrest(error, "user_roles");
    },
    "bulk",
  );
}

/*
 * Customer accounts (link-table model, replaces the old customer role row).
 * Idempotent upsert by company_id + user_id; a missing table is tolerated so
 * older schemas still seed.
 */
async function ensureCustomerAccount(
  companyId: string,
  userId: string,
  email: string,
  fullName: string,
) {
  await runWithRateLimit(
    admin,
    async (a) => {
      const { error } = await a
        .from("customer_accounts")
        .upsert(
          { company_id: companyId, user_id: userId, email, display_name: fullName },
          { onConflict: "company_id,user_id" },
        );
      if (error) throw fromPostgrest(error, "customer_accounts");
    },
    "bulk",
  );
}

/* ---------------------------------------------------------------------------
 * Core tenant seed (companies, members, services, pages).
 * --------------------------------------------------------------------------- */
async function seedCoreTenant(t: (typeof TENANTS)[number]) {
  const ownerEmail = `${t.slug}-owner@test.local`;
  const staffEmail = `${t.slug}-staff@test.local`;
  const customerEmail = `${t.slug}-customer@test.local`;

  const ownerId = await ensureUser(ownerEmail, PERSONA_PASSWORD, `${t.name} Owner`);
  const staffId = await ensureUser(staffEmail, PERSONA_PASSWORD, `${t.name} Staff`);
  const customerId = await ensureUser(customerEmail, PERSONA_PASSWORD, `${t.name} Customer`);

  await ensureRole(ownerId, "owner");
  await ensureRole(staffId, "staff");
  // `customer` is no longer an app_role value; the customer persona is linked
  // through customer_accounts (email match remains the RLS fallback) — the
  // actual upsert runs after the company row exists (see below).
  const pendingCustomerAccount = {
    userId: customerId,
    email: customerEmail,
    fullName: `${t.name} Customer`,
  };

  const company = await runWithRateLimit(
    admin,
    async (a) => {
      const { data, error } = await a
        .from("companies")
        .upsert(
          {
            slug: t.slug,
            name: t.name,
            owner_id: ownerId,
            accent_color: "#0f172a",
            template_key: t.theme,
          },
          /* The live unique index is on `slug` (companies_slug_key); a wider
           * conflict key (slug,owner_id) does not match it and PostgREST
           * rejects it with a 42P10 ON CONFLICT error. */
          { onConflict: "slug" },
        )
        .select("id")
        .single();
      if (error) throw fromPostgrest(error, "companies");
      return data;
    },
    "default",
  );
  if (!company) return null;

  // Link the customer persona through customer_accounts now that the company
  // row exists. On schemas without that table the persona still seeds via the
  // email-match RLS fallback.
  let customerAccountId: string | null = null;
  try {
    await ensureCustomerAccount(
      company.id,
      pendingCustomerAccount.userId,
      pendingCustomerAccount.email,
      pendingCustomerAccount.fullName,
    );
    // `bookings.customer_account_id` FKs customer_accounts.id (not the
    // customer user id), so fetch the link row id for the evidence bookings.
    const { data: link } = await admin
      .from("customer_accounts")
      .select("id")
      .eq("company_id", company.id)
      .eq("user_id", pendingCustomerAccount.userId)
      .maybeSingle();
    customerAccountId = (link as { id: string } | null)?.id ?? null;
  } catch (err) {
    if (err instanceof SeedError && err.code === "MISSING_TABLE") {
      log({
        level: "warn",
        phase: "seed",
        tenant: t.slug,
        table: "customer_accounts",
        message: "table absent; customer falls back to email match",
      });
    } else throw err;
  }

  await runWithRateLimit(
    admin,
    async (a) => {
      const { error } = await a
        .from("company_members")
        .upsert(
          { company_id: company.id, user_id: staffId, role: "staff" },
          { onConflict: "company_id,user_id" },
        );
      if (error) throw fromPostgrest(error, "company_members");
    },
    "bulk",
  );

  await runWithRateLimit(
    admin,
    async (a) => {
      const { error } = await a.from("pages").upsert(
        {
          company_id: company.id,
          slug: "home",
          title: `${t.name} — Home`,
          status: "published",
          published_at: new Date().toISOString(),
        },
        { onConflict: "company_id,slug" },
      );
      if (error) throw fromPostgrest(error, "pages");
    },
    "bulk",
  );

  return { company, ownerId, staffId, customerId, customerAccountId };
}

/* ---------------------------------------------------------------------------
 * Phase 3.2 evidence-tenant record: services, bookings, inbox, availability,
 * media. Each table write is classified and rate-limited; a missing table
 * surfaces as Data:MISSING_TABLE so environments without that table still
 * seed the core tenant.
 * --------------------------------------------------------------------------- */
async function seedDemoServices(companyId: string) {
  const seeded: string[] = [];
  for (const svc of DEMO_SERVICES) {
    try {
      await runWithRateLimit(
        admin,
        async (a) => {
          /* The live schema carries no unique constraint on (company_id, name),
           * so an ON CONFLICT upsert cannot be used — do a manual idempotent
           * get-then-upsert keyed on name, and dedupe any historical dupes. */
          const { data: existing } = await a
            .from("services")
            .select("id")
            .eq("company_id", companyId)
            .eq("name", svc.name)
            .limit(2);
          const matches = (existing ?? []) as Array<{ id: string }>;
          if (matches.length === 1) {
            const { error } = await a.from("services").update(svc).eq("id", matches[0].id);
            if (error) throw fromPostgrest(error, "services");
          } else if (matches.length > 1) {
            const { error: deleteError } = await a
              .from("services")
              .delete()
              .eq("company_id", companyId)
              .eq("name", svc.name)
              .neq("id", matches[0].id);
            if (deleteError) throw fromPostgrest(deleteError, "services");
            const { error } = await a.from("services").update(svc).eq("id", matches[0].id);
            if (error) throw fromPostgrest(error, "services");
          } else {
            const { error } = await a.from("services").insert({ company_id: companyId, ...svc });
            if (error) throw fromPostgrest(error, "services");
          }
        },
        "bulk",
      );
      seeded.push(svc.name);
    } catch (err) {
      log({
        level: "warn",
        phase: "seed",
        tenant: "que-demo",
        table: "services",
        message: String(err),
      });
      if (err instanceof SeedError && err.code === "MISSING_TABLE") return seeded;
      throw err;
    }
  }
  return seeded;
}

/* Deterministic UUID v5-ish hash of a string key — Postgres `id` columns are
 * uuid and reject string fixture ids. */
function keyToUuid(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  const h = Math.abs(hash).toString(16).padStart(8, "0");
  return `${h.padStart(8, "0")}-0000-4000-8000-${h.padStart(4, "0")}00000000`.slice(0, 36);
}

/* `customerAccountId` here is the customer_accounts link row id (pk), which is
 * what bookings.customer_account_id FKs. */
async function seedDemoBookings(
  companyId: string,
  customerAccountId: string | null,
  tenant: { slug: string; name: string },
) {
  const seeded: string[] = [];
  for (const b of DEMO_BOOKINGS) {
    try {
      await runWithRateLimit(
        admin,
        async (a) => {
          const { error } = await a.from("bookings").upsert(
            {
              id: keyToUuid(b.key),
              company_id: companyId,
              customer_name: `${tenant.name} Customer`,
              customer_email: `${tenant.slug}-customer@test.local`,
              customer_phone: null,
              customer_account_id: customerAccountId,
              service_id: null,
              staff_id: null,
              scheduled_at: b.when,
              status: b.status,
              notes: b.note,
              party_size: 1,
            },
            { onConflict: "id" },
          );
          if (error) throw fromPostgrest(error, "bookings");
        },
        "bulk",
      );
      seeded.push(b.key);
    } catch (err) {
      log({
        level: "warn",
        phase: "seed",
        tenant: "que-demo",
        table: "bookings",
        message: String(err),
      });
      if (err instanceof SeedError && err.code === "MISSING_TABLE") return seeded;
      throw err;
    }
  }
  return seeded;
}

async function seedDemoInbox(companyId: string, customerId: string) {
  const seeded: string[] = [];
  for (const item of DEMO_INBOX) {
    try {
      await runWithRateLimit(
        admin,
        async (a) => {
          const { error } = await a.from("inbox").upsert(
            {
              id: item.id,
              company_id: companyId,
              customer_id: customerId,
              from_email: item.from,
              subject: item.subject,
              body: item.message,
              status: item.status,
              /* `inbox`, `availability`, and `media` are absent on the current
               * schema (empty-table probe); the caller tolerates MISSING_TABLE
               * and logs a warning instead of failing the whole run. */
            },
            { onConflict: "id" },
          );
          if (error) throw fromPostgrest(error, "inbox");
        },
        "bulk",
      );
      seeded.push(item.id);
    } catch (err) {
      log({
        level: "warn",
        phase: "seed",
        tenant: "que-demo",
        table: "inbox",
        message: String(err),
      });
      if (err instanceof SeedError && err.code === "MISSING_TABLE") return seeded;
      throw err;
    }
  }
  return seeded;
}

async function seedDemoAvailability(companyId: string) {
  const seeded: string[] = [];
  // 14 days of windows, Mon–Fri, 09:00–17:00. One insert per weekday.
  for (let day = 0; day < 14; day++) {
    const date = new Date(Date.now() + day * 24 * 60 * 60 * 1000);
    const dow = date.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const windowStart = new Date(date);
    windowStart.setUTCHours(9, 0, 0, 0);
    const windowEnd = new Date(date);
    windowEnd.setUTCHours(17, 0, 0, 0);
    const id = `avail-${date.toISOString().slice(0, 10)}`;
    try {
      await runWithRateLimit(
        admin,
        async (a) => {
          const { error } = await a.from("availability").upsert(
            {
              id,
              company_id: companyId,
              starts_at: windowStart.toISOString(),
              ends_at: windowEnd.toISOString(),
              staff_id: null,
            },
            { onConflict: "id" },
          );
          if (error) throw fromPostgrest(error, "availability");
        },
        "bulk",
      );
      seeded.push(id);
    } catch (err) {
      log({
        level: "warn",
        phase: "seed",
        tenant: "que-demo",
        table: "availability",
        message: String(err),
      });
      if (err instanceof SeedError && err.code === "MISSING_TABLE") return seeded;
      throw err;
    }
  }
  return seeded;
}

async function seedDemoMedia(companyId: string) {
  const seeded: string[] = [];
  for (const m of DEMO_MEDIA) {
    try {
      await runWithRateLimit(
        admin,
        async (a) => {
          const { error } = await a.from("media").upsert(
            {
              id: m.id,
              company_id: companyId,
              kind: m.kind,
              src: m.src,
              alt: m.alt,
            },
            { onConflict: "id" },
          );
          if (error) throw fromPostgrest(error, "media");
        },
        "bulk",
      );
      seeded.push(m.id);
    } catch (err) {
      log({
        level: "warn",
        phase: "seed",
        tenant: "que-demo",
        table: "media",
        message: String(err),
      });
      if (err instanceof SeedError && err.code === "MISSING_TABLE") return seeded;
      throw err;
    }
  }
  return seeded;
}

/* ---------------------------------------------------------------------------
 * Main.
 * --------------------------------------------------------------------------- */
interface TenantRecord {
  slug: string;
  ownerEmail: string;
  staffEmail: string;
  customerEmail: string;
  password: string;
  evidence?: boolean;
  services?: string[];
  bookings?: string[];
  inbox?: string[];
  availability?: string[];
  media?: string[];
}

async function seed() {
  log({
    level: "info",
    phase: "seed",
    message: "seed run starting",
    meta: { tenants: TENANTS.map((t) => t.slug) },
  });
  const out: TenantRecord[] = [];

  for (const t of TENANTS) {
    // Phase 9.1 defence in depth: even inside a non-production project, a
    // tenant whose slug is not one of the reserved seeded prefixes is never
    // seeded. The URL guard above classifies the project; this filter
    // classifies each tenant.
    if (!isSeededTenantSlug(t.slug)) {
      log({
        level: "warn",
        phase: "production-guard",
        tenant: t.slug,
        message: "tenant slug is not a seeded prefix — skipped, never written",
      });
      continue;
    }
    const ownerEmail = `${t.slug}-owner@test.local`;
    const staffEmail = `${t.slug}-staff@test.local`;
    const customerEmail = `${t.slug}-customer@test.local`;

    try {
      const core = await seedCoreTenant(t);
      if (!core) {
        log({
          level: "warn",
          phase: "seed",
          tenant: t.slug,
          message: "company upsert returned nothing — skipping extras",
        });
        continue;
      }

      const record: TenantRecord = {
        slug: t.slug,
        ownerEmail,
        staffEmail,
        customerEmail,
        password: PERSONA_PASSWORD,
        ...(t.evidence ? { evidence: true } : {}),
      };

      if (t.evidence) {
        record.services = await seedDemoServices(core.company.id);
        record.bookings = await seedDemoBookings(core.company.id, core.customerAccountId, t);
        record.inbox = await seedDemoInbox(core.company.id, core.customerId);
        record.availability = await seedDemoAvailability(core.company.id);
        record.media = await seedDemoMedia(core.company.id);
        log({
          level: "audit",
          phase: "seed",
          tenant: t.slug,
          message: "evidence-tenant record complete",
          meta: {
            services: record.services.length,
            bookings: record.bookings.length,
            inbox: record.inbox.length,
            availability: record.availability.length,
            media: record.media.length,
          },
        });
      }

      out.push(record);
      log({ level: "info", phase: "seed", tenant: t.slug, message: `${t.slug} ✓` });
    } catch (err) {
      const classified =
        err instanceof SeedError ? err : new SeedError("Operational", "SEED_FAILED", String(err));
      log({
        level: "error",
        phase: "seed",
        tenant: t.slug,
        table: classified.table,
        message: `tenant seed failed: ${classified.message}`,
        meta: { classification: classified.classification, code: classified.code },
      });
      throw err;
    }
  }

  const outPath = "tests/.artifacts/seed.json";
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ tenants: out }, null, 2));
  log({ level: "info", phase: "seed", message: `wrote ${outPath} (${out.length} tenants)` });
}

seed().catch((e) => {
  log({ level: "error", phase: "seed", message: "seed run failed", meta: { error: String(e) } });
  process.exit(1);
});
