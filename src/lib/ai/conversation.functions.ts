/**
 * Conversation, Human Moderation & Feedback Server Functions (Track 2: Phase 9.2)
 *
 * Thin TanStack Start wrappers: each function validates its input with Zod
 * (TODO 1.6) and delegates to a handler core in
 * `conversation-handlers.server.ts`, which holds the logic, rate limiting,
 * and error handling (TODO 9.2) and is unit-tested directly. Schemas and
 * helpers are re-exported so existing import sites keep working.
 */

import { createServerFn } from "@tanstack/react-start";
import { runAgentTurn } from "@/lib/ai/agent-loop.server";
import {
  ConversationError,
  computeFeedbackReward,
  handleCustomerMessage,
  handleHumanAgentMessage,
  handleListAdminSessionMessages,
  handleListAdminSupportSessions,
  handleSubmitMessageFeedback,
  handleToggleHumanTakeover,
  handleUpdateSessionTriage,
  sendCustomerMessageSchema,
  sendHumanAgentMessageSchema,
  sessionIdSchema,
  submitMessageFeedbackSchema,
  toggleHumanTakeoverSchema,
  updateSessionTriageSchema,
} from "@/lib/ai/conversation-handlers.server";
import { rateLimit } from "@/lib/rate-limit.server";

export {
  ConversationError,
  computeFeedbackReward,
  sendCustomerMessageSchema,
  sendHumanAgentMessageSchema,
  sessionIdSchema,
  submitMessageFeedbackSchema,
  toggleHumanTakeoverSchema,
  updateSessionTriageSchema,
};

/**
 * Helper to get authoritative Supabase admin client for background or customer turns.
 */
async function getAdminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/**
 * Best-effort client IP for rate limiting. The header lookup is dynamically
 * imported and guarded so a missing request context (tests, background jobs)
 * degrades to the shared "unknown" bucket instead of crashing the handler.
 * X-Forwarded-For carries a proxy chain; the first entry is the client.
 */
async function getClientIp(): Promise<string> {
  try {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const raw =
      getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for") ?? getRequestHeader("x-real-ip");
    return raw?.split(",")[0]?.trim() || "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Public turn dispatcher: Receives visitor message and executes autonomous turn.
 */
export const sendCustomerMessage = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => sendCustomerMessageSchema.parse(data))
  .handler(async ({ data }) =>
    handleCustomerMessage(data, {
      supabase: await getAdminClient(),
      runAgentTurn,
      rateLimit,
      getClientIp,
    }),
  );

/**
 * Operator live message: Sends message with role: 'human_agent'.
 */
export const sendHumanAgentMessage = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => sendHumanAgentMessageSchema.parse(data))
  .handler(async ({ data }) =>
    handleHumanAgentMessage(data, { supabase: await getAdminClient() }),
  );

/**
 * Operator takeover toggle: Switches agent_paused on or off.
 */
export const toggleHumanTakeover = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => toggleHumanTakeoverSchema.parse(data))
  .handler(async ({ data }) =>
    handleToggleHumanTakeover(data, { supabase: await getAdminClient() }),
  );

/**
 * Triage management: Updates priority, status, and internal staff notes.
 */
export const updateSessionTriage = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => updateSessionTriageSchema.parse(data))
  .handler(async ({ data }) =>
    handleUpdateSessionTriage(data, { supabase: await getAdminClient() }),
  );

/**
 * Feedback engine: Records thumbs up/down, 1-5 rating, and computes turn reward.
 */
export const submitMessageFeedback = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => submitMessageFeedbackSchema.parse(data))
  .handler(async ({ data }) =>
    handleSubmitMessageFeedback(data, { supabase: await getAdminClient() }),
  );

/**
 * Super admin query: Fetches support sessions across all tenants with company metadata.
 */
export const listAdminSupportSessions = createServerFn({ method: "GET" }).handler(async () =>
  handleListAdminSupportSessions({ supabase: await getAdminClient() }),
);

/**
 * Admin query: Fetches conversation messages for a given session.
 */
export const listAdminSessionMessages = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => sessionIdSchema.parse(data))
  .handler(async ({ data }) =>
    handleListAdminSessionMessages(data, { supabase: await getAdminClient() }),
  );
