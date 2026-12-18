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
  handleAddSupportNote,
  handleCustomerMessage,
  handleGetSupportModerationStats,
  handleHumanAgentMessage,
  handleListAdminSessionMessages,
  handleListAdminSupportSessions,
  handleListSupportNotes,
  handleSubmitMessageFeedback,
  handleToggleHumanTakeover,
  handleUpdateSessionTriage,
  addSupportNoteSchema,
  sendCustomerMessageSchema,
  sendHumanAgentMessageSchema,
  sessionIdSchema,
  submitMessageFeedbackSchema,
  toggleHumanTakeoverSchema,
  updateSessionTriageSchema,
} from "@/lib/ai/conversation-handlers.server";
import { rateLimit } from "@/lib/rate-limit.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import {
  assertSuperAdmin,
  getSuperAdminAccess,
} from "@/lib/control-plane/super-admin.server";

export {
  ConversationError,
  computeFeedbackReward,
  addSupportNoteSchema,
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
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for") ??
      getRequestHeader("x-real-ip");
    return raw?.split(",")[0]?.trim() || "unknown";
  } catch {
    return "unknown";
  }
}

/* Console-exclusive functions use the common super-admin boundary
 * (auth + active session + AAL2 + role + allowlist). The shared
 * merchant-dashboard wrappers (sendHumanAgentMessage,
 * toggleHumanTakeover, updateSessionTriage) are authenticated
 * (Wave 4): the caller must be an AAL2 super admin OR a member/owner
 * of the company that owns the conversation session. Before Wave 4
 * they were unauthenticated service-role writes keyed only by
 * sessionId. Client-supplied operatorId is ignored; the verified
 * user id is recorded instead. */
async function authorizeConversationOperator(
  context: { supabase: never; userId: string; claims?: { aal?: string } | null },
  sessionId: string,
): Promise<void> {
  const admin = await getAdminClient();
  const { data: session, error } = await admin
    .from("conversation_sessions")
    .select("id, company_id")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw new Response(error.message, { status: 500 });
  if (!session) throw new Response("Conversation session not found", { status: 404 });
  const access = await getSuperAdminAccess(context as never);
  if (access.isAdmin) return;
  if (!session.company_id) {
    throw new Response("Forbidden: platform session requires super-admin access", {
      status: 403,
    });
  }
  const [{ data: member }, { data: owned }] = await Promise.all([
    admin
      .from("company_members")
      .select("id")
      .eq("user_id", context.userId)
      .eq("company_id", session.company_id)
      .maybeSingle(),
    admin
      .from("companies")
      .select("id")
      .eq("id", session.company_id)
      .eq("owner_id", context.userId)
      .maybeSingle(),
  ]);
  if (!member && !owned) {
    throw new Response("Forbidden: not an operator for this conversation", { status: 403 });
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => sendHumanAgentMessageSchema.parse(data))
  .handler(async ({ data, context }) => {
    await authorizeConversationOperator(context as never, data.sessionId);
    return handleHumanAgentMessage(
      { ...data, operatorId: context.userId },
      { supabase: await getAdminClient() },
    );
  });

/**
 * Operator takeover toggle: Switches agent_paused on or off.
 */
export const toggleHumanTakeover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => toggleHumanTakeoverSchema.parse(data))
  .handler(async ({ data, context }) => {
    await authorizeConversationOperator(context as never, data.sessionId);
    return handleToggleHumanTakeover(
      { ...data, operatorId: context.userId },
      { supabase: await getAdminClient() },
    );
  });

/**
 * Triage management: Updates priority, status, and internal staff notes.
 */
export const updateSessionTriage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => updateSessionTriageSchema.parse(data))
  .handler(async ({ data, context }) => {
    await authorizeConversationOperator(context as never, data.sessionId);
    return handleUpdateSessionTriage(data, { supabase: await getAdminClient() });
  });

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
export const listAdminSupportSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    return handleListAdminSupportSessions({ supabase: await getAdminClient() });
  });

/**
 * Admin query: Fetches conversation messages for a given session.
 */
export const listAdminSessionMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((data: unknown) => sessionIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    return handleListAdminSessionMessages(data, { supabase: await getAdminClient() });
  });

/**
 * Moderation console stats: token consumption, latency, satisfaction (TODO 10.3).
 */
export const getSupportModerationStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    return handleGetSupportModerationStats({ supabase: await getAdminClient() });
  });

/**
 * Coordination notes log: append-only audit_log entries per session (TODO 10.3).
 */
export const addSupportNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((data: unknown) => addSupportNoteSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    return handleAddSupportNote(
      { ...data, authorId: context.userId },
      { supabase: await getAdminClient() },
    );
  });

export const listSupportNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((data: unknown) => sessionIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    return handleListSupportNotes(data, { supabase: await getAdminClient() });
  });
