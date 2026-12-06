/**
 * TODO 1.6 + 9.2: validation, rate limiting, and error handling for the
 * conversation handler cores — proven by failure-mode tests.
 *
 * The cores are plain functions with injected dependencies, so no framework
 * or module mocking is needed: fakes are passed in directly. Schema tests
 * prove invalid input is rejected; handler tests prove the public turn fails
 * closed on rate limiting and insert failures, and that internal errors are
 * logged server-side and replaced with generic messages.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

import {
  ConversationError,
  type CustomerTurnDeps,
  type DbDeps,
  computeFeedbackReward,
  handleCustomerMessage,
  handleHumanAgentMessage,
  handleSubmitMessageFeedback,
  sendCustomerMessageSchema,
  sendHumanAgentMessageSchema,
  submitMessageFeedbackSchema,
  toggleHumanTakeoverSchema,
  updateSessionTriageSchema,
} from "../../src/lib/ai/conversation-handlers.server";

type QueryResult = { data: unknown; error: unknown };

/** Chainable Supabase query fake: every builder method returns itself, terminal calls resolve the canned result. */
interface QueryBuilderFake {
  select: (...args: unknown[]) => QueryBuilderFake;
  eq: (...args: unknown[]) => QueryBuilderFake;
  order: (...args: unknown[]) => QueryBuilderFake;
  limit: (...args: unknown[]) => QueryBuilderFake;
  maybeSingle: () => Promise<QueryResult>;
  single: () => Promise<QueryResult>;
  insert: (row: unknown) => Promise<QueryResult>;
  update: (...args: unknown[]) => QueryBuilderFake;
  then: (resolve: (v: QueryResult) => void) => void;
}

function makeQuery(result: QueryResult): QueryBuilderFake {
  const builder: QueryBuilderFake = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    limit: () => builder,
    maybeSingle: async () => result,
    single: async () => result,
    insert: async () => result,
    update: () => builder,
    then: (resolve) => resolve(result),
  };
  return builder;
}

let tableResults: Record<string, QueryResult>;
let fromFn: ReturnType<typeof vi.fn>;
let mockRunAgentTurn: ReturnType<typeof vi.fn>;
let mockRateLimit: ReturnType<typeof vi.fn>;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

function customerDeps() {
  // Fakes are intentionally untyped: they stand in for the Supabase client,
  // agent loop, and rate limiter without their full production shapes.
  return {
    supabase: { from: fromFn },
    runAgentTurn: mockRunAgentTurn,
    rateLimit: mockRateLimit,
    getClientIp: async () => "1.2.3.4",
  } as unknown as CustomerTurnDeps;
}

function dbDeps() {
  return { supabase: { from: fromFn } } as unknown as DbDeps;
}

beforeEach(() => {
  vi.clearAllMocks();
  tableResults = {
    services: { data: [], error: null },
    companies: { data: null, error: null },
    conversation_messages: { data: [], error: null },
    conversation_sessions: { data: null, error: null },
  };
  fromFn = vi.fn((table: string) => makeQuery(tableResults[table] ?? { data: null, error: null }));
  mockRateLimit = vi.fn(async () => ({ ok: true, tier: "ANONYMOUS" }));
  mockRunAgentTurn = vi.fn(async () => ({ finalContent: "Hello", paused: false, tokenCount: 7 }));
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sendCustomerMessageSchema (TODO 1.6)", () => {
  const valid = {
    companyId: "11111111-1111-4111-8111-111111111111",
    sessionId: "sess_abc123def_m1a2b3",
    content: "Do you have Saturday availability?",
    fingerprintHash: "fp_abc",
    currentPath: "/book",
  };

  it("accepts a widget-shaped payload", () => {
    expect(sendCustomerMessageSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts a payload without optional fields", () => {
    const { fingerprintHash: _f, currentPath: _p, ...minimal } = valid;
    expect(sendCustomerMessageSchema.safeParse(minimal).success).toBe(true);
  });

  it("rejects empty content", () => {
    expect(sendCustomerMessageSchema.safeParse({ ...valid, content: "" }).success).toBe(false);
  });

  it("rejects whitespace-only content", () => {
    expect(sendCustomerMessageSchema.safeParse({ ...valid, content: "   " }).success).toBe(false);
  });

  it("rejects oversized content", () => {
    expect(
      sendCustomerMessageSchema.safeParse({ ...valid, content: "x".repeat(4001) }).success,
    ).toBe(false);
  });

  it("rejects empty ids", () => {
    expect(sendCustomerMessageSchema.safeParse({ ...valid, companyId: "" }).success).toBe(false);
    expect(sendCustomerMessageSchema.safeParse({ ...valid, sessionId: "" }).success).toBe(false);
  });

  it("rejects oversized ids", () => {
    expect(
      sendCustomerMessageSchema.safeParse({ ...valid, sessionId: "s".repeat(129) }).success,
    ).toBe(false);
  });

  it("rejects a missing content field", () => {
    const { content: _c, ...noContent } = valid;
    expect(sendCustomerMessageSchema.safeParse(noContent).success).toBe(false);
  });
});

describe("operator + feedback schemas (TODO 9.2)", () => {
  it("sendHumanAgentMessageSchema rejects empty content", () => {
    expect(sendHumanAgentMessageSchema.safeParse({ sessionId: "s1", content: "" }).success).toBe(
      false,
    );
    expect(
      sendHumanAgentMessageSchema.safeParse({ sessionId: "s1", content: "Hi there" }).success,
    ).toBe(true);
  });

  it("toggleHumanTakeoverSchema requires a boolean pause", () => {
    expect(toggleHumanTakeoverSchema.safeParse({ sessionId: "s1", pause: "yes" }).success).toBe(
      false,
    );
    expect(toggleHumanTakeoverSchema.safeParse({ sessionId: "s1", pause: true }).success).toBe(
      true,
    );
  });

  it("updateSessionTriageSchema rejects unknown enums and empty updates", () => {
    expect(
      updateSessionTriageSchema.safeParse({ sessionId: "s1", priority: "critical" }).success,
    ).toBe(false);
    expect(updateSessionTriageSchema.safeParse({ sessionId: "s1", status: "bogus" }).success).toBe(
      false,
    );
    expect(updateSessionTriageSchema.safeParse({ sessionId: "s1" }).success).toBe(false);
    expect(
      updateSessionTriageSchema.safeParse({ sessionId: "s1", priority: "urgent" }).success,
    ).toBe(true);
    expect(
      updateSessionTriageSchema.safeParse({
        sessionId: "s1",
        status: "resolved",
        internalNotes: "done",
      }).success,
    ).toBe(true);
  });

  it("submitMessageFeedbackSchema bounds the rating to integers 1-5", () => {
    const base = { messageId: "m1", sessionId: "s1" };
    expect(submitMessageFeedbackSchema.safeParse({ ...base, rating: 0 }).success).toBe(false);
    expect(submitMessageFeedbackSchema.safeParse({ ...base, rating: 6 }).success).toBe(false);
    expect(submitMessageFeedbackSchema.safeParse({ ...base, rating: 2.5 }).success).toBe(false);
    expect(submitMessageFeedbackSchema.safeParse({ ...base, rating: 5 }).success).toBe(true);
    expect(submitMessageFeedbackSchema.safeParse({ ...base, thumbsUp: true }).success).toBe(true);
    expect(submitMessageFeedbackSchema.safeParse({ ...base, thumbsUp: "yes" }).success).toBe(false);
  });
});

describe("handleCustomerMessage (TODO 1.6 + 9.2)", () => {
  const payload = {
    companyId: "11111111-1111-4111-8111-111111111111",
    sessionId: "sess_abc123def_m1a2b3",
    content: "Do you have Saturday availability?",
  };

  it("runs the turn and returns the agent result on valid input", async () => {
    const res = await handleCustomerMessage(payload, customerDeps());
    expect(res.finalContent).toBe("Hello");
    expect(mockRateLimit).toHaveBeenCalledOnce();
    expect(mockRunAgentTurn).toHaveBeenCalledOnce();
    const rlArgs = mockRateLimit.mock.calls[0][0];
    expect(rlArgs.bucket).toBe("conversation.message");
    expect(rlArgs.failureMode).toBe("closed");
    expect(rlArgs.tenantId).toBe(payload.companyId);
    expect(rlArgs.key).toBe("1.2.3.4");
  });

  it("fails closed when rate limited, without touching the database or agent", async () => {
    mockRateLimit = vi.fn(async () => ({ ok: false, tier: "ANONYMOUS" }));
    await expect(handleCustomerMessage(payload, customerDeps())).rejects.toThrow(
      "Too many messages",
    );
    expect(fromFn).not.toHaveBeenCalled();
    expect(mockRunAgentTurn).not.toHaveBeenCalled();
  });

  it("fails closed when the user-message insert fails, without running the turn", async () => {
    tableResults.conversation_messages = { data: null, error: { message: "insert exploded" } };
    await expect(handleCustomerMessage(payload, customerDeps())).rejects.toThrow(
      "Failed to process message",
    );
    expect(mockRunAgentTurn).not.toHaveBeenCalled();
  });

  it("sanitizes agent-loop failures: generic message to the caller, detail in the server log", async () => {
    mockRunAgentTurn = vi.fn(async () => {
      throw new Error("llm exploded: sk-or-secret");
    });
    const caught = await handleCustomerMessage(payload, customerDeps()).catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ConversationError);
    expect((caught as Error).message).toBe("Failed to process message. Please try again.");
    expect((caught as Error).message).not.toContain("llm exploded");
    expect((caught as Error).message).not.toContain("sk-or-secret");
    expect(consoleErrorSpy).toHaveBeenCalled();
  });
});

describe("operator + feedback handler cores (TODO 9.2)", () => {
  it("handleHumanAgentMessage preserves the safe 'session not found' error", async () => {
    tableResults.conversation_sessions = { data: null, error: { message: "no rows" } };
    await expect(
      handleHumanAgentMessage({ sessionId: "missing", content: "Hello" }, dbDeps()),
    ).rejects.toThrow("Conversation session not found");
  });

  it("handleHumanAgentMessage sends the message when the session exists", async () => {
    tableResults.conversation_sessions = {
      data: { company_id: "c1", agent_paused: false },
      error: null,
    };
    const res = await handleHumanAgentMessage({ sessionId: "s1", content: "Hello" }, dbDeps());
    expect(res).toEqual({ success: true });
  });

  it("handleSubmitMessageFeedback sanitizes database errors", async () => {
    tableResults.conversation_messages = {
      data: null,
      error: { message: "db down: relation missing" },
    };
    const caught = await handleSubmitMessageFeedback(
      { messageId: "m1", sessionId: "s1", thumbsUp: true },
      dbDeps(),
    ).catch((e: unknown) => e);
    expect((caught as Error).message).toBe("Failed to record feedback. Please try again.");
    expect((caught as Error).message).not.toContain("db down");
  });

  it("handleSubmitMessageFeedback records the reward score on success", async () => {
    const res = await handleSubmitMessageFeedback(
      { messageId: "m1", sessionId: "s1", thumbsUp: true },
      dbDeps(),
    );
    expect(res).toEqual({ success: true, rewardScore: 1.0 });
    expect(computeFeedbackReward(undefined, 5)).toBe(1.0);
  });
});
