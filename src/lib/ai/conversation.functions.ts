/**
 * Conversation, Human Moderation & Feedback Server Functions (Track 2: Phase 9.2)
 *
 * Implements server functions & pure compute helpers:
 * - computeFeedbackReward: Pure mathematical reward scoring for feedback signals.
 * - sendCustomerMessage: Appends user message and runs ReAct reasoning loop.
 * - sendHumanAgentMessage: Allows operators to send live messages (role: 'human_agent') directly to customer session.
 * - toggleHumanTakeover: Toggles agent_paused and sets session status (human_takeover vs active).
 * - updateSessionTriage: Updates priority (urgent, high, medium, low), status, and appends internal_notes.
 * - submitMessageFeedback: Records user feedback (thumbs up/down, 1-5 rating) to compute reward scores.
 */

import { createServerFn } from "@tanstack/react-start";
import { runAgentTurn } from "@/lib/ai/agent-loop.server";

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

/**
 * Helper to get authoritative Supabase admin client for background or customer turns.
 */
async function getAdminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/**
 * Public turn dispatcher: Receives visitor message and executes autonomous turn.
 */
export const sendCustomerMessage = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      companyId: string;
      sessionId: string;
      content: string;
      fingerprintHash?: string;
      currentPath?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = await getAdminClient();
    const { companyId, sessionId, content } = data;

    // 1. Fetch company services for grounding
    const { data: services } = await supabase
      .from("services")
      .select("id, name, price_cents, duration_minutes")
      .eq("company_id", companyId);

    // 2. Fetch company contact info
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

    // 3. Fetch past conversation messages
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

    // 4. Log incoming user message
    await supabase.from("conversation_messages").insert({
      session_id: sessionId,
      company_id: companyId,
      role: "user",
      content,
    });

    // 5. Execute ReAct turn
    const result = await runAgentTurn({
      companyId,
      sessionId,
      userMessage: content,
      conversationHistory: history,
      knownServices: services ?? [],
      tenantContact,
      supabase,
    });

    // 6. Log assistant response
    if (!result.paused) {
      await supabase.from("conversation_messages").insert({
        session_id: sessionId,
        company_id: companyId,
        role: "assistant",
        content: result.finalContent,
        tokens_used: result.tokenCount,
      });
    }

    return result;
  });

/**
 * Operator live message: Sends message with role: 'human_agent'.
 */
export const sendHumanAgentMessage = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      sessionId: string;
      content: string;
      operatorId?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = await getAdminClient();
    const { sessionId, content, operatorId } = data;

    // Fetch session
    const { data: session, error } = await supabase
      .from("conversation_sessions")
      .select("company_id, agent_paused")
      .eq("id", sessionId)
      .single();

    if (error || !session) throw new Error("Conversation session not found");

    // Insert human message
    const { error: insErr } = await supabase
      .from("conversation_messages")
      .insert({
        session_id: sessionId,
        company_id: session.company_id,
        role: "human_agent",
        sender_id: operatorId ?? null,
        content,
      });

    if (insErr) throw insErr;

    return { success: true };
  });

/**
 * Operator takeover toggle: Switches agent_paused on or off.
 */
export const toggleHumanTakeover = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      sessionId: string;
      pause: boolean;
      operatorId?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = await getAdminClient();
    const { sessionId, pause, operatorId } = data;

    const { error } = await supabase
      .from("conversation_sessions")
      .update({
        agent_paused: pause,
        status: pause ? "human_takeover" : "active",
        takeover_by: pause ? operatorId ?? null : null,
      })
      .eq("id", sessionId);

    if (error) throw error;
    return { success: true, agent_paused: pause };
  });

/**
 * Triage management: Updates priority, status, and internal staff notes.
 */
export const updateSessionTriage = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      sessionId: string;
      priority?: "low" | "medium" | "high" | "urgent";
      status?: "active" | "human_takeover" | "escalated" | "waiting_customer" | "resolved" | "closed";
      internalNotes?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = await getAdminClient();
    const payload: Record<string, any> = {};

    if (data.priority) payload.priority = data.priority;
    if (data.status) payload.status = data.status;
    if (data.internalNotes !== undefined) payload.internal_notes = data.internalNotes;

    const { error } = await supabase
      .from("conversation_sessions")
      .update(payload)
      .eq("id", data.sessionId);

    if (error) throw error;
    return { success: true };
  });

/**
 * Feedback engine: Records thumbs up/down, 1-5 rating, and computes turn reward.
 */
export const submitMessageFeedback = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      messageId: string;
      sessionId: string;
      thumbsUp?: boolean;
      rating?: number;
      feedbackNote?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = await getAdminClient();
    const { messageId, sessionId, thumbsUp, rating } = data;

    const rewardScore = computeFeedbackReward(thumbsUp, rating);

    const { error } = await supabase
      .from("conversation_messages")
      .update({ reward_score: rewardScore })
      .eq("id", messageId);

    if (error) throw error;

    if (rating !== undefined) {
      await supabase
        .from("conversation_sessions")
        .update({ satisfaction_rating: rating })
        .eq("id", sessionId);
    }

    return { success: true, rewardScore };
  });

/**
 * Super admin query: Fetches support sessions across all tenants with company metadata.
 */
export const listAdminSupportSessions = createServerFn({ method: "GET" })
  .handler(async () => {
    const supabase = await getAdminClient();
    const { data: sessions, error } = await supabase
      .from("conversation_sessions")
      .select(`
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
      `)
      .order("last_message_at", { ascending: false })
      .limit(100);

    if (error) throw error;
    return sessions ?? [];
  });

/**
 * Admin query: Fetches conversation messages for a given session.
 */
export const listAdminSessionMessages = createServerFn({ method: "POST" })
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ data }) => {
    const supabase = await getAdminClient();
    const { data: messages, error } = await supabase
      .from("conversation_messages")
      .select("id, role, content, tokens_used, reward_score, created_at")
      .eq("session_id", data.sessionId)
      .order("created_at", { ascending: true })
      .limit(150);

    if (error) throw error;
    return messages ?? [];
  });
