/**
 * Multi-tenant test data seeder — Phase 3.2 extended.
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
  if (/relation ".+" does not exist/i.test(err.message)) {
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
  {
    slug: "consultation",
    name: "1:1 Consultation",
    duration_minutes: 60,
    price_cents: 4900,
    active: true,
  },
  {
    slug: "group-session",
    name: "Group Session",
    duration_minutes: 90,
    price_cents: 2500,
    active: true,
  },
  { slug: "follow-up", name: "Follow-up Call", duration_minutes: 20, price_cents: 0, active: true },
];

const DEMO_BOOKINGS = [
  {
    id: "booking-past-completed",
    when: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    status: "completed",
    note: "Completed past booking — anchors the owner workline history.",
  },
  {
    id: "booking-past-cancelled",
    when: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    status: "cancelled",
    note: "Cancelled past booking — exercises the follow-up signal.",
  },
  {
    id: "booking-upcoming-today",
    when: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
    status: "confirmed",
    note: "Today's upcoming booking — the 'Today's schedule' evidence card.",
  },
  {
    id: "booking-upcoming-future",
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

async function ensureRole(userId: string, role: string) {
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
  await ensureRole(customerId, "customer");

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
            brand_primary: "#0f172a",
            theme: t.theme,
          },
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

  return { company, ownerId, staffId, customerId };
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
          const { error } = await a
            .from("services")
            .upsert({ company_id: companyId, ...svc }, { onConflict: "company_id,slug" });
          if (error) throw fromPostgrest(error, "services");
        },
        "bulk",
      );
      seeded.push(svc.slug);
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

async function seedDemoBookings(companyId: string, customerId: string) {
  const seeded: string[] = [];
  for (const b of DEMO_BOOKINGS) {
    try {
      await runWithRateLimit(
        admin,
        async (a) => {
          const { error } = await a.from("bookings").upsert(
            {
              id: b.id,
              company_id: companyId,
              customer_id: customerId,
              service_id: null,
              scheduled_at: b.when,
              status: b.status,
              note: b.note,
            },
            { onConflict: "id" },
          );
          if (error) throw fromPostgrest(error, "bookings");
        },
        "bulk",
      );
      seeded.push(b.id);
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
        record.bookings = await seedDemoBookings(core.company.id, core.customerId);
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
