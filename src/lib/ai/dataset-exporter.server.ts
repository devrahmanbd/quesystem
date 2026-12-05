/**
 * Training Dataset Exporter for RLHF / DPO Alignment (Track 2: Phase 9.3)
 *
 * Responsibilities:
 * - Queries high-reward and corrected conversation transcripts.
 * - Formulates standard paired preference JSONL records ({ prompt, chosen, rejected, reward }).
 * - Exports formatted dataset for local fine-tuning of Nemotron models.
 */

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pairRlhfRecords, type RlhfSourceMessage } from "@/lib/ai/rlhf-pairing";

export interface RlhfDataPoint {
  prompt: string;
  chosen: string;
  rejected?: string;
  reward: number;
  metadata?: {
    sessionId: string;
    tokensUsed: number;
    channel: string;
  };
}

/**
 * Super admin server function to export RLHF dataset in JSONL format.
 */
export const exportRlhfDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { minReward?: number; limit?: number }) => input)
  .handler(async ({ data, context }) => {
    // Assert super admin access
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden: Super Admin access required");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const minReward = data.minReward ?? 0.0;
    const limit = data.limit ?? 500;

    // 1. Fetch assistant messages with positive reward scores
    const { data: messages, error } = await supabaseAdmin
      .from("conversation_messages")
      .select("id, session_id, role, content, reward_score, tokens_used, created_at")
      .eq("role", "assistant")
      .gte("reward_score", minReward)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;

    // 2. Resolve each message's preceding prompt + session channel, then pair
    // through the pure core (rlhf-pairing.ts). Channels resolve in one query;
    // the per-message prompt lookup keeps the previous query shape (the N+1
    // is a known follow-up, not changed here).
    const sessionIds = [
      ...new Set(
        (messages ?? []).map((m) => m.session_id).filter((id): id is string => id !== null),
      ),
    ];
    const channelBySession = new Map<string, string | null>();
    if (sessionIds.length > 0) {
      const { data: sessions } = await supabaseAdmin
        .from("conversation_sessions")
        .select("id, channel")
        .in("id", sessionIds);
      for (const s of sessions ?? []) channelBySession.set(s.id, s.channel);
    }
    const sources: RlhfSourceMessage[] = [];
    for (const msg of messages ?? []) {
      // Sessionless messages cannot pair: the prompt lookup below
      // matches nothing for a null session id, so they previously
      // produced no record. Skip explicitly to keep session_id
      // narrowed to string for the rest of the loop.
      if (msg.session_id === null) continue;
      const { data: userMsg } = await supabaseAdmin
        .from("conversation_messages")
        .select("content")
        .eq("session_id", msg.session_id)
        .eq("role", "user")
        .lt("created_at", msg.created_at)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      sources.push({
        sessionId: msg.session_id,
        content: msg.content,
        rewardScore: msg.reward_score,
        tokensUsed: msg.tokens_used,
        createdAt: msg.created_at,
        precedingPrompt: userMsg?.content ?? null,
        channel: channelBySession.get(msg.session_id) ?? null,
      });
    }
    const dataset: RlhfDataPoint[] = pairRlhfRecords({
      assistantMessages: sources,
      minReward,
      limit,
    }).map((r) => ({
      prompt: r.prompt,
      chosen: r.chosen,
      reward: r.reward,
      metadata: {
        sessionId: r.sessionId,
        tokensUsed: r.tokensUsed,
        channel: r.channel,
      },
    }));

    // 3. Serialize as JSONL (newline-delimited JSON)
    const jsonlContent = dataset.map((d) => JSON.stringify(d)).join("\n");

    return {
      count: dataset.length,
      jsonl: jsonlContent,
    };
  });
