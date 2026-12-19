/**
 * Truthful surfaces (audit 2026-12-19, item 5): the integrations
 * catalogue derives status from real signals, the eligible-entries
 * projection carries no contact/token, waitlist join validation rejects
 * past windows and bad party sizes, and the public claim surfaces
 * (developers, llms.txt, integrations page) do not advertise retired or
 * deferred capability as live.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { deriveIntegrationCatalogue, type IntegrationSignals } from "@/lib/integration-catalogue";
import { parseEligibleWaitlistEntries } from "@/lib/recovery-actions";
import { validateWaitlistJoinTarget, type WaitlistJoinTarget } from "@/lib/workflows.functions";

const read = (...parts: string[]) => readFileSync(join(process.cwd(), ...parts), "utf-8");

const emptySignals: IntegrationSignals = {
  calendarProviders: [],
  feedKinds: [],
  paymentProviders: [],
  channels: { email: false, sms: false, whatsapp: false },
  smtpConfigured: false,
  zoomConfigured: false,
  gtmConfigured: false,
};

describe("integration catalogue truthfulness", () => {
  it("with no signals, nothing is connected or on", () => {
    const entries = deriveIntegrationCatalogue(emptySignals);
    expect(entries.length).toBeGreaterThan(20);
    for (const entry of entries) {
      expect(entry.status, entry.name).not.toBe("connected");
      expect(entry.status, entry.name).not.toBe("on");
      expect(entry.statusLabel.toLowerCase(), entry.name).not.toBe("live");
    }
    const byName = new Map(entries.map((e) => [e.name, e]));
    expect(byName.get("Stripe")?.status).toBe("not_available");
    expect(byName.get("SMS (Twilio)")?.status).toBe("off");
    expect(byName.get("WhatsApp (Meta)")?.status).toBe("off");
    expect(byName.get("SAML SSO")?.status).toBe("not_available");
    expect(byName.get("Outbound webhooks")?.status).toBe("not_available");
    // Removed/absent adapters are not advertised at all.
    expect(byName.has("Resend")).toBe(false);
    expect([...byName.keys()].join(" ")).not.toMatch(/ultramsg/i);
  });

  it("connected/on only follow real signals", () => {
    const entries = deriveIntegrationCatalogue({
      ...emptySignals,
      calendarProviders: ["google"],
      feedKinds: ["caldav"],
      channels: { email: true, sms: false, whatsapp: false },
      smtpConfigured: true,
      zoomConfigured: true,
    });
    const byName = new Map(entries.map((e) => [e.name, e]));
    expect(byName.get("Google Calendar")?.status).toBe("connected");
    expect(byName.get("Microsoft Outlook")?.status).toBe("not_connected");
    expect(byName.get("Calendar feeds (iCal / CalDAV)")?.status).toBe("connected");
    expect(byName.get("Google Meet")?.status).toBe("connected");
    expect(byName.get("Email (SMTP)")?.status).toBe("on");
    expect(byName.get("SMS (Twilio)")?.status).toBe("off");
    // Stored payment details never make charging look live.
    const withPayment = deriveIntegrationCatalogue({
      ...emptySignals,
      paymentProviders: ["stripe"],
    });
    const stripe = withPayment.find((e) => e.name === "Stripe");
    expect(stripe?.status).toBe("not_available");
    expect(stripe?.detail).toMatch(/charging is off/i);
  });

  it("integrations page has no hardcoded live status", () => {
    const source = read("src/routes/_authenticated/dashboard.integrations.tsx");
    expect(source).not.toContain('status: "live"');
    expect(source).toContain("getIntegrationCatalogue");
  });
});

describe("eligible waitlist entries projection", () => {
  it("parses RPC rows and drops malformed ones, with no contact fields", () => {
    const parsed = parseEligibleWaitlistEntries([
      {
        entry_id: "11111111-1111-4111-8111-111111111111",
        customer_name: "Walt",
        party_size: 2,
        staff_id: null,
        preferred_from: null,
        preferred_to: null,
        created_at: "2026-12-19T00:00:00Z",
        customer_email: "walt@example.invalid",
        notify_token: "secret",
      },
      { entry_id: 42 },
      "nope",
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].customerName).toBe("Walt");
    expect(JSON.stringify(parsed)).not.toContain("example.invalid");
    expect(JSON.stringify(parsed)).not.toContain("secret");
    expect(parseEligibleWaitlistEntries(null)).toEqual([]);
  });

  it("migration mirrors offer eligibility and fixes member-owner RLS + dedupe", () => {
    const sql = read("supabase/migrations/20261219120000_waitlist_eligible_matches.sql");
    expect(sql).toContain("list_eligible_waitlist_entries_for_recovery");
    expect(sql).toContain("released_waitlist_slot_is_offered");
    expect(sql).toContain("recovery_actor_is_owner");
    expect(sql).toContain("m.role::text = 'owner'");
    expect(sql).toContain("waitlist_live_join_dedupe_idx");
    expect(sql).not.toMatch(/GRANT EXECUTE[^;]*TO (anon|PUBLIC)/);
  });

  it("recovery dropdown uses eligible entries, not a service-only filter", () => {
    const source = read("src/routes/_authenticated/dashboard.recovery.tsx");
    expect(source).toContain("getEligibleWaitlistEntries");
    expect(source).not.toContain("board.waiting");
    expect(source).not.toContain("entry.service_id === slot.serviceId");
  });
});

describe("waitlist join validation", () => {
  const target: WaitlistJoinTarget = {
    company: { id: "c1", is_published: true, is_suspended: false },
    service: {
      id: "s1",
      company_id: "c1",
      is_active: true,
      assignment_mode: "single",
      assigned_staff_ids: ["st1"],
      allow_group: true,
      max_party_size: 4,
      capacity: 4,
    },
    staff: { id: "st1", company_id: "c1" },
  };
  const base = {
    companyId: "c1",
    serviceId: "s1",
    staffId: "st1",
    name: "Walt",
    email: "walt@example.com",
  };
  const now = new Date("2026-12-19T12:00:00Z");

  it("accepts a future window and valid party size", () => {
    expect(() =>
      validateWaitlistJoinTarget(
        {
          ...base,
          preferredFrom: "2026-12-20T00:00:00Z",
          preferredTo: "2026-12-20T23:59:59Z",
          partySize: 3,
        },
        target,
        now,
      ),
    ).not.toThrow();
  });

  it("rejects a past window", () => {
    expect(() =>
      validateWaitlistJoinTarget(
        { ...base, preferredFrom: "2026-12-18T00:00:00Z", preferredTo: "2026-12-18T23:59:59Z" },
        target,
        now,
      ),
    ).toThrow(/already passed/);
  });

  it("rejects invalid email and oversize party", () => {
    expect(() => validateWaitlistJoinTarget({ ...base, email: "nope" }, target, now)).toThrow(
      /valid email/,
    );
    expect(() => validateWaitlistJoinTarget({ ...base, partySize: 9 }, target, now)).toThrow(
      /Party size/,
    );
  });

  it("join surface exists in the public booking no-slots state with honest copy", () => {
    const book = read("src/routes/u.$slug.book.tsx");
    expect(book).toContain("WaitlistJoin");
    const joinComponent = read("src/components/waitlist-join.tsx");
    expect(joinComponent).toContain("joinWaitlist");
    expect(joinComponent).toMatch(/does not hold/);
    expect(joinComponent).not.toMatch(/we will (text|message|notify) you/i);
  });
});

describe("public claim surfaces", () => {
  it("developers page does not sell the retired API/SDK", () => {
    const source = read("src/routes/developers.tsx");
    expect(source).not.toContain("npm install @que/sdk");
    expect(source).not.toContain("que-embed.v1.js");
    expect(source).toMatch(/retired/i);
    expect(source).toMatch(/410/);
  });

  it("llms.txt states beta reality", () => {
    const llms = read("public/llms.txt");
    expect(llms).toMatch(/beta/i);
    expect(llms).toMatch(/SMS, WhatsApp, Telegram, and Discord notifications are off/);
    expect(llms).toMatch(/Payments and deposits are deferred/);
    expect(llms).not.toMatch(/14-day trial access|Stripe card holds|visual CMS|carrier-direct/i);
  });

  it("support and docs index carry no invented SLA/counts/deposit claims", () => {
    const support = read("src/routes/support.tsx");
    expect(support).not.toContain("help@que.app");
    expect(support).not.toMatch(/4-hour|white-glove|20\+ locales|named engineer/i);
    const docsIndex = read("src/routes/docs.index.tsx");
    expect(docsIndex).toContain("DOC_PAGES");
    expect(docsIndex).not.toMatch(/View \d+ articles|Configure Stripe|upfront deposits/i);
  });
});
