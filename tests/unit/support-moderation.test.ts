/**
 * TODO 10.3: moderation console stats + coordination notes cores, proven
 * with the same chainable-query fakes as the 1.6/9.2 conversation tests.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

import {
  ConversationError,
  type DbDeps,
  addSupportNoteSchema,
  handleAddSupportNote,
  handleGetSupportModerationStats,
  handleListSupportNotes,
} from "../../src/lib/ai/conversation-handlers.server";

type QueryResult = { data: unknown; error: unknown };

/** Chainable Supabase query fake: every builder method returns itself, terminal calls resolve the canned result. */
interface QueryBuilderFake {
  select: (...args: unknown[]) => QueryBuilderFake;
  eq: (...args: unknown[]) => QueryBuilderFake;
  order: (...args: unknown[]) => QueryBuilderFake;
  limit: (...args: unknown[]) => QueryBuilderFake;
  insert: (row: unknown) => Promise<QueryResult>;
  then: (resolve: (v: QueryResult) => void) => void;
}

function makeQuery(result: QueryResult, calls: string[]): QueryBuilderFake {
  const builder: QueryBuilderFake = {
    select: (...args: unknown[]) => {
      calls.push(`select:${args[0]}`);
      return builder;
    },
    eq: (...args: unknown[]) => {
      calls.push(`eq:${args[0]}=${args[1]}`);
      return builder;
    },
    order: () => builder,
    limit: (...args: unknown[]) => {
      calls.push(`limit:${args[0]}`);
      return builder;
    },
    insert: async (row: unknown) => {
      calls.push(`insert:${JSON.stringify(row)}`);
      return result;
    },
    then: (resolve) => resolve(result),
  };
  return builder;
}

let tableResults: Record<string, QueryResult>;
let calls: string[];
let fromFn: ReturnType<typeof vi.fn>;

function dbDeps() {
  return { supabase: { from: fromFn } } as unknown as DbDeps;
}

beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  tableResults = {
    conversation_messages: { data: [], error: null },
    conversation_sessions: { data: [], error: null },
    audit_log: { data: [], error: null },
  };
  fromFn = vi.fn((table: string) => makeQuery(tableResults[table], calls));
});

describe("handleGetSupportModerationStats", () => {
  it("aggregates tokens, assistant-only latency, and satisfaction", async () => {
    tableResults.conversation_messages = {
      data: [
        { tokens_used: 100, latency_ms: 200, role: "assistant" },
        { tokens_used: 50, latency_ms: 900, role: "user" },
        { tokens_used: null, latency_ms: 0, role: "assistant" },
        { tokens_used: 25, latency_ms: 400, role: "assistant" },
      ],
      error: null,
    };
    tableResults.conversation_sessions = {
      data: [{ satisfaction_rating: 5 }, { satisfaction_rating: 3 }, { satisfaction_rating: null }],
      error: null,
    };
    const stats = await handleGetSupportModerationStats(dbDeps());
    expect(stats.totalTokens).toBe(175);
    expect(stats.avgLatencyMs).toBe(300);
    expect(stats.satisfactionAvg).toBe(4);
    expect(stats.ratedSessions).toBe(2);
    expect(stats.messagesCapped).toBe(false);
    expect(stats.sessionsCapped).toBe(false);
  });

  it("returns nulls on empty data and flags capped reads", async () => {
    const empty = await handleGetSupportModerationStats(dbDeps());
    expect(empty.totalTokens).toBe(0);
    expect(empty.avgLatencyMs).toBeNull();
    expect(empty.satisfactionAvg).toBeNull();
    expect(empty.ratedSessions).toBe(0);
    tableResults.conversation_messages = {
      data: Array.from({ length: 5000 }, () => ({
        tokens_used: 1,
        latency_ms: null,
        role: "user",
      })),
      error: null,
    };
    const capped = await handleGetSupportModerationStats(dbDeps());
    expect(capped.messagesCapped).toBe(true);
    expect(capped.messagesConsidered).toBe(5000);
  });

  it("fails closed with a generic message on query errors", async () => {
    tableResults.conversation_messages = { data: null, error: { message: "boom" } };
    await expect(handleGetSupportModerationStats(dbDeps())).rejects.toThrow(ConversationError);
    await expect(handleGetSupportModerationStats(dbDeps())).rejects.toThrow(
      "Failed to load moderation stats.",
    );
  });
});

describe("support note cores", () => {
  it("rejects empty and overlong notes at the schema", () => {
    expect(() => addSupportNoteSchema.parse({ sessionId: "s1", note: "  " })).toThrow();
    expect(() => addSupportNoteSchema.parse({ sessionId: "s1", note: "x".repeat(2001) })).toThrow();
    expect(
      addSupportNoteSchema.parse({ sessionId: "s1", note: "hello", authorId: "u1" }).note,
    ).toBe("hello");
  });

  it("inserts an audit_log row with the note shape", async () => {
    const result = await handleAddSupportNote(
      { sessionId: "sess-1", note: "escalated to billing", authorId: "op-9" },
      dbDeps(),
    );
    expect(result).toEqual({ success: true });
    expect(fromFn).toHaveBeenCalledWith("audit_log");
    const insertCall = calls.find((c) => c.startsWith("insert:"));
    expect(insertCall).toContain('"action":"support_note"');
    expect(insertCall).toContain('"target_type":"conversation_session"');
    expect(insertCall).toContain('"target_id":"sess-1"');
    expect(insertCall).toContain('"actor_id":"op-9"');
    expect(insertCall).toContain('"note":"escalated to billing"');
  });

  it("lists notes shaped from audit_log rows, newest first", async () => {
    tableResults.audit_log = {
      data: [
        {
          id: "n2",
          actor_id: "op-2",
          metadata: { note: "second" },
          created_at: "2026-11-17T02:00:00.000Z",
        },
        { id: "n1", actor_id: null, metadata: {}, created_at: "2026-11-17T01:00:00.000Z" },
      ],
      error: null,
    };
    const notes = await handleListSupportNotes({ sessionId: "sess-1" }, dbDeps());
    expect(notes).toEqual([
      { id: "n2", authorId: "op-2", note: "second", createdAt: "2026-11-17T02:00:00.000Z" },
      { id: "n1", authorId: null, note: "", createdAt: "2026-11-17T01:00:00.000Z" },
    ]);
    expect(calls).toContain("eq:action=support_note");
    expect(calls).toContain("eq:target_id=sess-1");
  });

  it("fails closed with generic messages on note errors", async () => {
    tableResults.audit_log = { data: null, error: { message: "boom" } };
    await expect(handleAddSupportNote({ sessionId: "s1", note: "x" }, dbDeps())).rejects.toThrow(
      "Failed to save coordination note.",
    );
    await expect(handleListSupportNotes({ sessionId: "s1" }, dbDeps())).rejects.toThrow(
      "Failed to load coordination notes.",
    );
  });
});

describe("moderation console wiring (source contract)", () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");
  const panel = read("src/components/admin/support-moderation-panel.tsx");
  const consoleRoute = read("src/routes/_authenticated/root.tsx");
  const wrappers = read("src/lib/ai/conversation.functions.ts");
  const hook = read("src/hooks/use-support-realtime.ts");

  it("the admin list functions and new functions are super-admin gated", () => {
    for (const name of [
      "listAdminSupportSessions",
      "listAdminSessionMessages",
      "getSupportModerationStats",
      "addSupportNote",
      "listSupportNotes",
    ]) {
      expect(wrappers).toContain(name);
    }
    expect(wrappers).toContain("requireSupabaseAuth");
    expect(wrappers).toContain("requireActiveSession");
    expect(wrappers).toContain("requireAal2");
    expect(wrappers).toContain("assertSuperAdmin");
    // Wave 2: the common guard replaces the hand-rolled has_role check.
    expect(wrappers).toContain('from "@/lib/control-plane/super-admin.server"');
    expect(wrappers).not.toContain('rpc("has_role"');
  });

  it("the panel renders stats, the coordination log, and the dataset button", () => {
    expect(panel).toContain("Tokens used");
    expect(panel).toContain("Avg assistant latency");
    expect(panel).toContain("Satisfaction rate");
    expect(panel).toContain("Coordination log");
    expect(panel).toContain("Download RLHF Training Dataset (.jsonl)");
    expect(panel).toContain("animate-ping");
  });

  it("the console owns the realtime subscription and the tab badge", () => {
    expect(consoleRoute).toContain("useSupportRealtime");
    expect(consoleRoute).toContain("newMessageSessionIds");
    expect(consoleRoute).toContain("admin-support-sessions");
    expect(consoleRoute).toContain("playSupportChime");
    expect(consoleRoute).toContain("SupportModerationPanel");
  });

  it("the realtime hook accepts per-surface query keys", () => {
    expect(hook).toContain("sessionsKey");
    expect(hook).toContain("messagesKeyPrefix");
    expect(hook).toContain("merchant-support-sessions");
  });
});
