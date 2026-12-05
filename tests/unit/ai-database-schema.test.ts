/**
 * Phase 5 Unit Tests: AI Database Schema & Invariants
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { WORKLOAD_TIERS } from "../../src/lib/disaster-recovery.server";

describe("Phase 5 AI Database Schema & Migration Invariants", () => {
  const migrationPath = resolve(
    process.cwd(),
    "supabase/migrations/20260910000000_ai_support_agent_tables.sql",
  );
  const sql = readFileSync(migrationPath, "utf-8");

  it("contains all 6 required AI tables", () => {
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.visitor_personas");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.conversation_sessions");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.conversation_messages");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.support_tickets");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.callback_requests");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.company_knowledge_base");
  });

  it("guarantees ML immortality invariants with decoupled personas and ON DELETE SET NULL", () => {
    // Visitor personas decoupled from auth.users (no user FK)
    expect(sql).toMatch(
      /visitor_personas\s*\([\s\S]*?company_id UUID NOT NULL REFERENCES public\.companies/,
    );
    expect(sql).not.toMatch(/visitor_personas\s*\([\s\S]*?user_id UUID REFERENCES auth\.users/);

    // Customer foreign key on conversation_sessions uses ON DELETE SET NULL
    expect(sql).toContain(
      "customer_id UUID REFERENCES public.customer_accounts(id) ON DELETE SET NULL",
    );

    // Takeover user FK on conversation_sessions uses ON DELETE SET NULL
    expect(sql).toContain("takeover_by UUID REFERENCES auth.users(id) ON DELETE SET NULL");

    // Sender FK on conversation_messages uses ON DELETE SET NULL
    expect(sql).toContain("sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL");
  });

  it("enforces human takeover and triage columns on conversation_sessions", () => {
    expect(sql).toContain("agent_paused BOOLEAN NOT NULL DEFAULT false");
    expect(sql).toContain(
      "CHECK (status IN ('active', 'human_takeover', 'escalated', 'waiting_customer', 'resolved', 'closed'))",
    );
    expect(sql).toContain("CHECK (priority IN ('low', 'medium', 'high', 'urgent'))");
    expect(sql).toContain("internal_notes TEXT");
    expect(sql).toContain("unread_staff_messages INT NOT NULL DEFAULT 0");
  });

  it("supports human_agent role in conversation_messages", () => {
    expect(sql).toContain("CHECK (role IN ('user', 'assistant', 'system', 'tool', 'human_agent'))");
  });

  it("includes automated triggers for timestamp maintenance and turn counting", () => {
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.set_updated_at_ai()");
    expect(sql).toContain(
      "CREATE OR REPLACE FUNCTION public.track_conversation_message_activity()",
    );
    expect(sql).toContain("trg_conv_messages_activity");
  });

  it("enforces strict Multi-Tenant RLS and Super Admin bypass on all 6 tables", () => {
    expect(sql).toContain("ALTER TABLE public.visitor_personas ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.callback_requests ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.company_knowledge_base ENABLE ROW LEVEL SECURITY;");

    expect(sql).toContain("Super admins full access visitor personas");
    expect(sql).toContain("Super admins full access conversation sessions");
    expect(sql).toContain("Super admins full access conversation messages");
    expect(sql).toContain("Super admins full access support tickets");
    expect(sql).toContain("Super admins full access callback requests");
    expect(sql).toContain("Super admins full access company knowledge base");
  });

  it("registers all 6 tables in Disaster Recovery Tier 2", () => {
    const tier2Tables = WORKLOAD_TIERS.tier_2.tables;
    expect(tier2Tables).toContain("visitor_personas");
    expect(tier2Tables).toContain("conversation_sessions");
    expect(tier2Tables).toContain("conversation_messages");
    expect(tier2Tables).toContain("support_tickets");
    expect(tier2Tables).toContain("callback_requests");
    expect(tier2Tables).toContain("company_knowledge_base");
  });
});
