/**
 * Unit & Contract Test Suite: Phase 16 ML Training Data Immortality & PII Pseudonymization Engine
 *
 * Validates:
 * 1. Vault Schema Architecture: ON DELETE SET NULL foreign key definitions and nullable tenant links.
 * 2. Deterministic Pseudonymization: Consistent cryptographic hashing across multi-turn dialogues.
 * 3. Comprehensive PII Scrubbing: Emails, phones, addresses, SSNs, credit cards, and customer names.
 * 4. Tool Payload Scrubbing: Deep recursive JSON redaction preserving tool schema and operational telemetry.
 * 5. Visitor Persona Decoupling: IP masking and coarse geolocation preserving behavioral journey telemetry.
 * 6. Hard-Delete Retention Simulation: Hard delete of customer or company retains 100% of ML dialogue turns.
 * 7. DPO/RLHF Dataset Formatting: Clean preference pairs export with 0% unmasked PII.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  hashIdentifier,
  maskPiiInText,
  scrubToolPayload,
  scrubVisitorPersona,
  pseudonymizeUserData,
  formatImmortalDpoRecord,
} from "../../src/lib/ai/data-immortality.server";

describe("Phase 16.1: Permanent Training Vault Architecture & Migrations", () => {
  const migrationPath = path.resolve(
    __dirname,
    "../../supabase/migrations/20260910000001_ml_data_immortality_vault.sql",
  );

  it("defines migration for foreign key decoupling and nullability", () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sql = fs.readFileSync(migrationPath, "utf8");

    // Check DROP NOT NULL on foreign keys
    expect(sql).toContain(
      "ALTER TABLE public.visitor_personas \n    ALTER COLUMN company_id DROP NOT NULL;",
    );
    expect(sql).toContain(
      "ALTER TABLE public.conversation_sessions \n    ALTER COLUMN company_id DROP NOT NULL;",
    );
    expect(sql).toContain(
      "ALTER TABLE public.conversation_messages \n    ALTER COLUMN session_id DROP NOT NULL;",
    );
    expect(sql).toContain(
      "ALTER TABLE public.conversation_messages \n    ALTER COLUMN company_id DROP NOT NULL;",
    );

    // Check ON DELETE SET NULL constraint enforcement
    expect(sql).toContain(
      "FOREIGN KEY (company_id) \n    REFERENCES public.companies(id) \n    ON DELETE SET NULL;",
    );
    expect(sql).toContain(
      "FOREIGN KEY (session_id) \n    REFERENCES public.conversation_sessions(id) \n    ON DELETE SET NULL;",
    );

    // Check explicit vault preservation flag
    expect(sql).toContain("is_immortalized");
  });
});

describe("Phase 16.2: Deterministic PII Pseudonymization Engine", () => {
  it("produces deterministic cryptographic hashes for identical identifiers", () => {
    const email = "client.alex@domain.com";
    const hash1 = hashIdentifier(email, "USER");
    const hash2 = hashIdentifier(email, "USER");
    const hash3 = hashIdentifier("  CLIENT.ALEX@domain.com  ", "USER");

    expect(hash1).toMatch(/^\[REDACTED_USER_[A-F0-9]{12}\]$/);
    expect(hash1).toBe(hash2);
    expect(hash1).toBe(hash3); // Case-insensitive and trimmed consistency
  });

  it("redacts emails, phone numbers, addresses, and customer names while preserving dialogue flow", () => {
    const rawTranscript =
      "Hello, my name is Eleanor Vance. You can reach me at eleanor.vance@hillhouse.org or (415) 555-0199. " +
      "I live at 742 Evergreen Terrace and need an emergency plumbing consultation for $250 tomorrow at 10am.";

    const { maskedText, piiCount, replacements } = maskPiiInText(rawTranscript, {
      name: "Eleanor Vance",
      email: "eleanor.vance@hillhouse.org",
      phone: "(415) 555-0199",
      address: "742 Evergreen Terrace",
    });

    expect(piiCount).toBeGreaterThanOrEqual(4);
    expect(maskedText).not.toContain("Eleanor Vance");
    expect(maskedText).not.toContain("eleanor.vance@hillhouse.org");
    expect(maskedText).not.toContain("(415) 555-0199");
    expect(maskedText).not.toContain("742 Evergreen Terrace");

    // Preserves operational dialogue context, intent, and pricing
    expect(maskedText).toContain("emergency plumbing consultation");
    expect(maskedText).toContain("$250");
    expect(maskedText).toContain("tomorrow at 10am");

    // Check replacement tokens
    expect(replacements["Eleanor Vance"]).toBeDefined();
    expect(replacements["eleanor.vance@hillhouse.org"]).toBeDefined();
  });

  it("maintains coreference resolution across multi-turn messages via identical hashes", () => {
    const turn1 = "My email is samantha@example.io, please send confirmation there.";
    const turn2 = "I also need you to cc samantha@example.io on the receipt.";

    const mask1 = maskPiiInText(turn1);
    const mask2 = maskPiiInText(turn2);

    const token1 = mask1.replacements["samantha@example.io"];
    const token2 = mask2.replacements["samantha@example.io"];

    expect(token1).toBeDefined();
    expect(token1).toBe(token2);
    expect(mask1.maskedText).toContain(token1);
    expect(mask2.maskedText).toContain(token1);
  });

  it("recursively scrubs PII from tool arguments and tool results without altering tool schema", () => {
    const toolCallArgs = {
      service_id: "srv_plumbing_consult",
      appointment_time: "2026-09-15T14:00:00Z",
      duration_minutes: 60,
      customer_details: {
        customer_name: "Marcus Aurelius",
        customer_email: "marcus@rome.gov",
        customer_phone: "+1 555-014-9988",
        billing_address: "12 Imperial Way",
      },
      confirmed: true,
    };

    // scrubToolPayload preserves the tool-call structure, redacting only
    // the PII values, so the scrubbed payload keeps this shape.
    interface ScrubbedToolCall {
      service_id: unknown;
      appointment_time: unknown;
      duration_minutes: unknown;
      confirmed: unknown;
      customer_details: {
        customer_name: unknown;
        customer_email: unknown;
        customer_phone: unknown;
        billing_address: unknown;
      };
    }
    const scrubbed = scrubToolPayload(toolCallArgs) as ScrubbedToolCall;

    // Assert structural preservation
    expect(scrubbed.service_id).toBe("srv_plumbing_consult");
    expect(scrubbed.appointment_time).toBe("2026-09-15T14:00:00Z");
    expect(scrubbed.duration_minutes).toBe(60);
    expect(scrubbed.confirmed).toBe(true);

    // Assert deep PII redaction
    expect(scrubbed.customer_details.customer_name).toMatch(/^\[REDACTED_USER_/);
    expect(scrubbed.customer_details.customer_email).toMatch(/^\[REDACTED_USER_/);
    expect(scrubbed.customer_details.customer_phone).toMatch(/^\[REDACTED_USER_/);
    expect(scrubbed.customer_details.billing_address).toMatch(/^\[REDACTED_USER_/);
    expect(scrubbed.customer_details.customer_name).not.toBe("Marcus Aurelius");
  });

  it("decouples and anonymizes visitor persona telemetry", () => {
    const rawPersona = {
      id: "persona-123",
      company_id: "comp-456",
      fingerprint_hash: "fp_browser_hash_987",
      ip_address: "198.51.100.42",
      cf_connecting_ip: "198.51.100.42",
      country: "US",
      city: "San Francisco",
      browser: "Chrome",
      os: "macOS",
      device_class: "desktop",
      screen_res: "1920x1080",
      utm_source: "google_search",
      journey_pages: ["/services", "/pricing", "/book"],
      lead_score: 85,
    };

    const scrubbed = scrubVisitorPersona(rawPersona);

    expect(scrubbed.ip_address).toMatch(/^\[REDACTED_IP_/);
    expect(scrubbed.cf_connecting_ip).toMatch(/^\[REDACTED_IP_/);
    expect(scrubbed.city).toBe("[REDACTED_CITY]");

    // Behavioral ML metrics remain 100% intact
    expect(scrubbed.country).toBe("US");
    expect(scrubbed.browser).toBe("Chrome");
    expect(scrubbed.os).toBe("macOS");
    expect(scrubbed.device_class).toBe("desktop");
    expect(scrubbed.screen_res).toBe("1920x1080");
    expect(scrubbed.utm_source).toBe("google_search");
    expect(scrubbed.journey_pages).toEqual(["/services", "/pricing", "/book"]);
    expect(scrubbed.lead_score).toBe(85);
  });
});

describe("Phase 16.3: ML Data Immortality & Hard-Delete Retention Simulation", () => {
  let mockDatabase: {
    companies: Array<Record<string, unknown>>;
    customers: Array<Record<string, unknown>>;
    visitor_personas: Array<Record<string, unknown>>;
    conversation_sessions: Array<Record<string, unknown>>;
    conversation_messages: Array<Record<string, unknown>>;
  };

  beforeEach(() => {
    mockDatabase = {
      companies: [{ id: "comp-100", name: "Apex Dental" }],
      customers: [
        {
          id: "cust-200",
          company_id: "comp-100",
          full_name: "Jane Doe",
          email: "jane@dental.com",
          phone: "555-9000",
        },
      ],
      visitor_personas: [
        {
          id: "vp-300",
          company_id: "comp-100",
          fingerprint_hash: "hash_abc",
          ip_address: "203.0.113.19",
        },
      ],
      conversation_sessions: [
        {
          id: "sess-400",
          company_id: "comp-100",
          customer_id: "cust-200",
          visitor_persona_id: "vp-300",
          status: "resolved",
          turn_count: 2,
          sentiment_score: 0.9,
          is_immortalized: true,
        },
      ],
      conversation_messages: [
        {
          id: "msg-501",
          session_id: "sess-400",
          company_id: "comp-100",
          role: "user",
          content: "Can I schedule a teeth cleaning with Jane Doe at jane@dental.com?",
          reward_score: 0,
          tokens_used: 18,
          latency_ms: 120,
          is_pseudonymized: false,
        },
        {
          id: "msg-502",
          session_id: "sess-400",
          company_id: "comp-100",
          role: "assistant",
          content: "Certainly Jane! We have openings this Thursday at 2:00 PM for teeth cleaning.",
          reward_score: 0.95,
          tokens_used: 24,
          latency_ms: 380,
          is_pseudonymized: false,
        },
      ],
    };
  });

  it("preserves 100% of messages, sessions, and personas when customer and company are hard deleted", () => {
    // Simulate PostgreSQL ON DELETE SET NULL cascade trigger
    const hardDeleteCustomer = (customerId: string) => {
      mockDatabase.customers = mockDatabase.customers.filter((c) => c.id !== customerId);
      // Foreign key action: ON DELETE SET NULL on conversation_sessions.customer_id
      for (const session of mockDatabase.conversation_sessions) {
        if (session.customer_id === customerId) {
          session.customer_id = null;
        }
      }
    };

    const hardDeleteCompany = (companyId: string) => {
      mockDatabase.companies = mockDatabase.companies.filter((c) => c.id !== companyId);
      // Foreign key action: ON DELETE SET NULL across vault tables
      for (const persona of mockDatabase.visitor_personas) {
        if (persona.company_id === companyId) {
          persona.company_id = null;
        }
      }
      for (const session of mockDatabase.conversation_sessions) {
        if (session.company_id === companyId) {
          session.company_id = null;
        }
      }
      for (const msg of mockDatabase.conversation_messages) {
        if (msg.company_id === companyId) {
          msg.company_id = null;
        }
      }
    };

    // Execute hard delete
    hardDeleteCustomer("cust-200");
    hardDeleteCompany("comp-100");

    // Verify company and customer are eradicated
    expect(mockDatabase.customers.length).toBe(0);
    expect(mockDatabase.companies.length).toBe(0);

    // Verify 100% ML Data Immortality: sessions, turns, and personas are fully preserved
    expect(mockDatabase.conversation_sessions.length).toBe(1);
    expect(mockDatabase.conversation_sessions[0].company_id).toBeNull();
    expect(mockDatabase.conversation_sessions[0].customer_id).toBeNull();
    expect(mockDatabase.conversation_sessions[0].turn_count).toBe(2);

    expect(mockDatabase.conversation_messages.length).toBe(2);
    expect(mockDatabase.conversation_messages[0].session_id).toBe("sess-400");
    expect(mockDatabase.conversation_messages[0].company_id).toBeNull();
    expect(mockDatabase.conversation_messages[1].reward_score).toBe(0.95);
    expect(mockDatabase.conversation_messages[1].tokens_used).toBe(24);

    expect(mockDatabase.visitor_personas.length).toBe(1);
    expect(mockDatabase.visitor_personas[0].company_id).toBeNull();
  });

  it("executes pseudonymizeUserData to satisfy GDPR Article 17 and retain ML utility", async () => {
    // Setup Mock Supabase Client
    const mockSupabase = {
      from: vi.fn((table: string) => {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          in: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "cust-200",
              full_name: "Jane Doe",
              email: "jane@dental.com",
              phone: "555-9000",
              company_id: "comp-100",
            },
          }),
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
            in: vi.fn().mockResolvedValue({ error: null }),
          }),
        };
      }),
    };

    const result = await pseudonymizeUserData("cust-200", {
      supabase: mockSupabase as unknown as SupabaseClient,
      knownPii: {
        name: "Jane Doe",
        email: "jane@dental.com",
      },
    });

    expect(result.success).toBe(true);
    expect(result.userId).toBe("cust-200");
    expect(mockSupabase.from).toHaveBeenCalledWith("customer_accounts");
    expect(mockSupabase.from).toHaveBeenCalledWith("conversation_sessions");
  });

  it("formats pseudonymized dialogue turns into clean DPO/RLHF preference records with zero unmasked PII", () => {
    const userTurn = {
      content: "Can you send the appointment invite to dev.r@example.com or call 555-432-1099?",
    };
    const assistantTurn = {
      content: "I have booked your session and dispatched the confirmation to dev.r@example.com.",
      reward_score: 0.92,
      tokens_used: 35,
      latency_ms: 290,
      session_id: "sess-999",
      is_pseudonymized: true,
    };

    const dpoRecord = formatImmortalDpoRecord(userTurn, assistantTurn);

    // Verify DPO Schema
    expect(dpoRecord.reward_score).toBe(0.92);
    expect(dpoRecord.tokens_used).toBe(35);
    expect(dpoRecord.latency_ms).toBe(290);
    expect(dpoRecord.is_pseudonymized).toBe(true);
    expect(dpoRecord.metadata.sessionId).toBe("sess-999");
    expect(dpoRecord.metadata.channel).toBe("web_chat");

    // Verify Zero Unmasked PII
    expect(dpoRecord.prompt).not.toContain("dev.r@example.com");
    expect(dpoRecord.prompt).not.toContain("555-432-1099");
    expect(dpoRecord.prompt).toMatch(/\[REDACTED_USER_[A-F0-9]{12}\]/);
    expect(dpoRecord.prompt).toMatch(/\[REDACTED_PHONE_[A-F0-9]{12}\]/);

    expect(dpoRecord.chosen).not.toContain("dev.r@example.com");
    expect(dpoRecord.chosen).toMatch(/\[REDACTED_USER_[A-F0-9]{12}\]/);

    // Valid serializable JSON
    const serialized = JSON.stringify(dpoRecord);
    expect(serialized).toContain("reward_score");
    expect(serialized).not.toContain("dev.r@example.com");
  });
});
