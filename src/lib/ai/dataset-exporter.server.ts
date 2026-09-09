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
  .inputValidator(
    (input: {
      minReward?: number;
      limit?: number;
    }) => input,
  )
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

    const dataset: RlhfDataPoint[] = [];

    // 2. Pair each assistant message with preceding user prompt
    for (const msg of messages ?? []) {
      const { data: userMsg } = await supabaseAdmin
        .from("conversation_messages")
        .select("content")
        .eq("session_id", msg.session_id)
        .eq("role", "user")
        .lt("created_at", msg.created_at)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (userMsg?.content) {
        dataset.push({
          prompt: userMsg.content,
          chosen: msg.content,
          reward: Number(msg.reward_score ?? 1.0),
          metadata: {
            sessionId: msg.session_id,
            tokensUsed: msg.tokens_used ?? 0,
            channel: "web_chat",
          },
        });
      }
    }

    // 3. Serialize as JSONL (newline-delimited JSON)
    const jsonlContent = dataset.map((d) => JSON.stringify(d)).join("\n");

    return {
      count: dataset.length,
      jsonl: jsonlContent,
    };
  });
