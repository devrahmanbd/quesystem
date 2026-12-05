/**
 * Conversation handler cores (TODO 1.6 + 9.2).
 *
 * All conversation logic lives here as plain async functions so it can be
 * unit-tested without the TanStack Start server-function runtime (which needs
 * the framework's vite plugin to produce invokable functions). The thin
 * `conversation.functions.ts` wrappers only validate input and inject the
 * real dependencies.
 *
 * - Input schemas: Zod validation for every endpoint (TODO 1.6). IDs are
 *   bounded non-empty strings, not UUIDs: the chat widget generates session
 *   ids as "sess_<random>_<timestamp>", so a UUID schema would reject real
 *   traffic. Values go into parameterized Supabase queries, so the bound
 *   (non-empty, max length) is the validation that matters.
 * - Rate limiting: the public turn is limited per client IP before any
 *   database or LLM work, failing closed when the limiter backend is down.
 * - Error handling (TODO 9.2): every core runs inside try/catch. Failures the
 *   caller can act on are thrown as ConversationError; anything else is
 *   logged server-side and replaced with a generic message, so database
 *   internals never leak to the client.
 */

import { z } from "zod";
import type { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { runAgentTurn } from "@/lib/ai/agent-loop.server";
import type { rateLimit } from "@/lib/rate-limit.server";

/**
 * Error safe to surface to the caller verbatim. Cores throw this for
 * expected, user-actionable failures (rate limited, session not found).
 */
export class ConversationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConversationError";
  }
}

/**
 * Pure helper to compute turn reward score:
 * - thumbsUp: +1.0
 * - thumbsDown: -1.0
 * - rating 1-5 scaled to range [-1.0, +1.0] (1 -> -1.0, 3 -> 0.0, 5 -> +1.0)
 */
export function computeFeedbackReward(thumbsUp?: boolean, rating?: number): number {
  if (thumbsUp !== undefined) {
    return thumbsUp ? 1.0 : -1.0;
  }
  if (rating !== undefined) {
    return (Math.min(5, Math.max(1, rating)) - 3) / 2.0;
  }
  return 0.0;
}

const idSchema = z.string().trim().min(1).max(128);
const contentSchema = z.string().trim().min(1).max(4000);

export const sendCustomerMessageSchema = z.object({
  companyId: idSchema,
  sessionId: idSchema,
  content: contentSchema,
  fingerprintHash: z.string().trim().max(128).optional(),
  currentPath: z.string().trim().max(2048).optional(),
});

export const sendHumanAgentMessageSchema = z.object({
  sessionId: idSchema,
  content: contentSchema,
  operatorId: idSchema.optional(),
});

export const toggleHumanTakeoverSchema = z.object({
  sessionId: idSchema,
  pause: z.boolean(),
  operatorId: idSchema.optional(),
});

export const updateSessionTriageSchema = z
  .object({
    sessionId: idSchema,
    priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
    status: z
      .enum(["active", "human_takeover", "escalated", "waiting_customer", "resolved", "closed"])
      .optional(),
    internalNotes: z.string().trim().max(4000).optional(),
  })
  .refine(
    (d) => d.priority !== undefined || d.status !== undefined || d.internalNotes !== undefined,
    {
      message: "At least one of priority, status, or internalNotes is required",
    },
  );

export const addSupportNoteSchema = z.object({
  sessionId: idSchema,
  note: z.string().trim().min(1).max(2000),
  authorId: idSchema.optional(),
});

export const submitMessageFeedbackSchema = z.object({
  messageId: idSchema,
  sessionId: idSchema,
  thumbsUp: z.boolean().optional(),
  rating: z.number().int().min(1).max(5).optional(),
  feedbackNote: z.string().trim().max(2000).optional(),
});

export const sessionIdSchema = z.object({
  sessionId: idSchema,
});

export type DbDeps = {
  supabase: typeof supabaseAdmin;
};

export type CustomerTurnDeps = DbDeps & {
  runAgentTurn: typeof runAgentTurn;
  rateLimit: typeof rateLimit;
  getClientIp: () => Promise<string>;
};

function logHandlerError(fnName: string, error: unknown): void {
  console.error(
    `[conversation] ${fnName} failed:`,
    error instanceof Error ? error.message : String(error),
  );
}

/**
 * Public turn dispatcher: receives a visitor message and executes an autonomous turn.
 */
export async function handleCustomerMessage(
  input: z.infer<typeof sendCustomerMessageSchema>,
  deps: CustomerTurnDeps,
) {
  try {
    // Rate-limit before any database or LLM work. Each turn costs an LLM
    // call, so the bucket fails closed when the limiter backend is down —
    // the turn needs Postgres for everything anyway, so a dead backend
    // means the turn cannot run regardless. 30 turns / 10 min per IP is
    // generous for a human chat session and tight for a flood.
    const rl = await deps.rateLimit({
      bucket: "conversation.message",
      key: await deps.getClientIp(),
      limit: 30,
      windowSec: 600,
      tier: "ANONYMOUS",
      tenantId: input.companyId,
      failureMode: "closed",
    });
    if (!rl.ok) {
      throw new ConversationError("Too many messages. Please try again later.");
    }

    const { supabase } = deps;
    const { companyId, sessionId, content } = input;

    // 1. Fetch company services for grounding (fail-soft: grounding only)
    const { data: services } = await supabase
      .from("services")
      .select("id, name, price_cents, duration_minutes")
      .eq("company_id", companyId);

    // 2. Fetch company contact info (fail-soft: defaults apply below)
    const { data: company } = await supabase
      .from("companies")
      .select("name, phone, email, address")
      .eq("id", companyId)
      .maybeSingle();

    const tenantContact = {
      company_name: company?.name ?? "Our Company",
      phone: company?.phone,
      email: company?.email,
      address: company?.address,
    };

    // 3. Fetch past conversation messages (fail-soft: turn proceeds without history)
    const { data: messages } = await supabase
      .from("conversation_messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true })
      .limit(20);

    const history = (messages ?? []).map((m: any) => ({
      role: m.role as "user" | "assistant" | "system" | "tool",
      content: m.content,
    }));

    // 4. Log incoming user message (fail-closed: never run a turn for a
    // message we could not record, or the transcript gains a reply with no
    // question attached).
    const { error: userMessageError } = await supabase.from("conversation_messages").insert({
      session_id: sessionId,
      company_id: companyId,
      role: "user",
      content,
    });
    if (userMessageError) throw new Error(userMessageError.message);

    // 5. Execute ReAct turn
    const result = await deps.runAgentTurn({
      companyId,
      sessionId,
      userMessage: content,
      conversationHistory: history,
      knownServices: services ?? [],
      tenantContact,
      supabase,
    });

    // 6. Log assistant response (fail-soft: the turn already succeeded, so
    // a logging failure must not turn a good answer into a client error).
    if (!result.paused) {
      const { error: assistantMessageError } = await supabase.from("conversation_messages").insert({
        session_id: sessionId,
        company_id: companyId,
        role: "assistant",
        content: result.finalContent,
        tokens_used: result.tokenCount,
      });
      if (assistantMessageError) {
        console.error(
          "[conversation] assistant message log failed:",
          assistantMessageError.message,
        );
      }
    }

    return result;
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("sendCustomerMessage", error);
    throw new ConversationError("Failed to process message. Please try again.");
  }
}

/**
 * Operator live message: sends a message with role: 'human_agent'.
 */
export async function handleHumanAgentMessage(
  input: z.infer<typeof sendHumanAgentMessageSchema>,
  deps: DbDeps,
) {
  try {
    const { supabase } = deps;
    const { sessionId, content, operatorId } = input;

    // Fetch session
    const { data: session, error } = await supabase
      .from("conversation_sessions")
      .select("company_id, agent_paused")
      .eq("id", sessionId)
      .single();

    if (error || !session) throw new ConversationError("Conversation session not found");

    // Insert human message
    const { error: insErr } = await supabase.from("conversation_messages").insert({
      session_id: sessionId,
      company_id: session.company_id,
      role: "human_agent",
      sender_id: operatorId ?? null,
      content,
    });

    if (insErr) throw new Error(insErr.message);

    return { success: true };
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("sendHumanAgentMessage", error);
    throw new ConversationError("Failed to send message. Please try again.");
  }
}

/**
 * Operator takeover toggle: switches agent_paused on or off.
 */
export async function handleToggleHumanTakeover(
  input: z.infer<typeof toggleHumanTakeoverSchema>,
  deps: DbDeps,
) {
  try {
    const { supabase } = deps;
    const { sessionId, pause, operatorId } = input;

    const { error } = await supabase
      .from("conversation_sessions")
      .update({
        agent_paused: pause,
        status: pause ? "human_takeover" : "active",
        takeover_by: pause ? (operatorId ?? null) : null,
      })
      .eq("id", sessionId);

    if (error) throw new Error(error.message);
    return { success: true, agent_paused: pause };
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("toggleHumanTakeover", error);
    throw new ConversationError("Failed to update takeover. Please try again.");
  }
}

/**
 * Triage management: updates priority, status, and internal staff notes.
 */
export async function handleUpdateSessionTriage(
  input: z.infer<typeof updateSessionTriageSchema>,
  deps: DbDeps,
) {
  try {
    const { supabase } = deps;
    const payload: Record<string, any> = {};

    if (input.priority) payload.priority = input.priority;
    if (input.status) payload.status = input.status;
    if (input.internalNotes !== undefined) payload.internal_notes = input.internalNotes;

    const { error } = await supabase
      .from("conversation_sessions")
      .update(payload)
      .eq("id", input.sessionId);

    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("updateSessionTriage", error);
    throw new ConversationError("Failed to update triage. Please try again.");
  }
}

/**
 * Feedback engine: records thumbs up/down, 1-5 rating, and computes turn reward.
 */
export async function handleSubmitMessageFeedback(
  input: z.infer<typeof submitMessageFeedbackSchema>,
  deps: DbDeps,
) {
  try {
    const { supabase } = deps;
    const { messageId, sessionId, thumbsUp, rating } = input;

    const rewardScore = computeFeedbackReward(thumbsUp, rating);

    const { error } = await supabase
      .from("conversation_messages")
      .update({ reward_score: rewardScore })
      .eq("id", messageId);

    if (error) throw new Error(error.message);

    if (rating !== undefined) {
      const { error: ratingError } = await supabase
        .from("conversation_sessions")
        .update({ satisfaction_rating: rating })
        .eq("id", sessionId);
      if (ratingError) {
        console.error("[conversation] satisfaction rating update failed:", ratingError.message);
      }
    }

    return { success: true, rewardScore };
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("submitMessageFeedback", error);
    throw new ConversationError("Failed to record feedback. Please try again.");
  }
}

/**
 * Super admin query: fetches support sessions across all tenants with company metadata.
 */
export async function handleListAdminSupportSessions(deps: DbDeps) {
  try {
    const { supabase } = deps;
    const { data: sessions, error } = await supabase
      .from("conversation_sessions")
      .select(
        `
        id,
        company_id,
        channel,
        status,
        priority,
        agent_paused,
        internal_notes,
        unread_staff_messages,
        last_message_at,
        turn_count,
        created_at,
        companies ( id, name, slug )
      `,
      )
      .order("last_message_at", { ascending: false })
      .limit(100);

    if (error) throw new Error(error.message);
    return sessions ?? [];
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("listAdminSupportSessions", error);
    throw new ConversationError("Failed to load support sessions.");
  }
}

/**
 * Admin query: fetches conversation messages for a given session.
 */
export async function handleListAdminSessionMessages(
  input: z.infer<typeof sessionIdSchema>,
  deps: DbDeps,
) {
  try {
    const { supabase } = deps;
    const { data: messages, error } = await supabase
      .from("conversation_messages")
      .select("id, role, content, tokens_used, reward_score, created_at")
      .eq("session_id", input.sessionId)
      .order("created_at", { ascending: true })
      .limit(150);

    if (error) throw new Error(error.message);
    return messages ?? [];
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("listAdminSessionMessages", error);
    throw new ConversationError("Failed to load session messages.");
  }
}
export interface SupportModerationStats {
  totalTokens: number;
  avgLatencyMs: number | null;
  satisfactionAvg: number | null;
  ratedSessions: number;
  sessionsConsidered: number;
  messagesConsidered: number;
  messagesCapped: boolean;
  sessionsCapped: boolean;
}

const STATS_LIMIT = 5000;

/**
 * Moderation console stats (TODO 10.3): all-time aggregates over the most
 * recent STATS_LIMIT rows, with capped flags so the UI can label partial
 * coverage honestly instead of implying exact totals.
 */
export async function handleGetSupportModerationStats(
  deps: DbDeps,
): Promise<SupportModerationStats> {
  try {
    const { supabase } = deps;
    const { data: messages, error: msgErr } = await supabase
      .from("conversation_messages")
      .select("tokens_used, latency_ms, role")
      .order("created_at", { ascending: false })
      .limit(STATS_LIMIT);
    if (msgErr) throw new Error(msgErr.message);
    const rows = messages ?? [];
    let totalTokens = 0;
    const latencies: number[] = [];
    for (const m of rows) {
      totalTokens += Number(m.tokens_used ?? 0);
      if (m.role === "assistant" && typeof m.latency_ms === "number" && m.latency_ms > 0) {
        latencies.push(m.latency_ms);
      }
    }
    const { data: sessions, error: sessErr } = await supabase
      .from("conversation_sessions")
      .select("satisfaction_rating")
      .order("created_at", { ascending: false })
      .limit(STATS_LIMIT);
    if (sessErr) throw new Error(sessErr.message);
    const sessRows = sessions ?? [];
    const ratings = sessRows
      .map((s) => s.satisfaction_rating)
      .filter((r): r is number => typeof r === "number");
    const avg = (xs: number[]) =>
      xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;
    return {
      totalTokens,
      avgLatencyMs: avg(latencies),
      satisfactionAvg: avg(ratings),
      ratedSessions: ratings.length,
      sessionsConsidered: sessRows.length,
      messagesConsidered: rows.length,
      messagesCapped: rows.length >= STATS_LIMIT,
      sessionsCapped: sessRows.length >= STATS_LIMIT,
    };
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("getSupportModerationStats", error);
    throw new ConversationError("Failed to load moderation stats.");
  }
}

export interface SupportNoteRow {
  id: string;
  authorId: string | null;
  note: string;
  createdAt: string;
}

/**
 * Coordination note (TODO 10.3): an append-only audit_log entry, not an
 * overwrite of the session's single internal_notes field. audit_log is
 * super-admin-only by RLS, which is exactly the audience for cross-team
 * coordination notes; the entries also surface in the console's Audit tab.
 */
export async function handleAddSupportNote(
  input: z.infer<typeof addSupportNoteSchema>,
  deps: DbDeps,
) {
  try {
    const { supabase } = deps;
    const { error } = await supabase.from("audit_log").insert({
      actor_id: input.authorId ?? null,
      action: "support_note",
      target_type: "conversation_session",
      target_id: input.sessionId,
      metadata: { note: input.note },
    });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("addSupportNote", error);
    throw new ConversationError("Failed to save coordination note.");
  }
}

export async function handleListSupportNotes(
  input: z.infer<typeof sessionIdSchema>,
  deps: DbDeps,
): Promise<SupportNoteRow[]> {
  try {
    const { supabase } = deps;
    const { data, error } = await supabase
      .from("audit_log")
      .select("id, actor_id, metadata, created_at")
      .eq("action", "support_note")
      .eq("target_id", input.sessionId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      authorId: row.actor_id,
      note:
        typeof (row.metadata as { note?: unknown })?.note === "string"
          ? (row.metadata as { note: string }).note
          : "",
      createdAt: row.created_at,
    }));
  } catch (error) {
    if (error instanceof ConversationError) throw error;
    logHandlerError("listSupportNotes", error);
    throw new ConversationError("Failed to load coordination notes.");
  }
}
