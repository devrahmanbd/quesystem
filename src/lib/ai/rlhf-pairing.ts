/**
 * Pure RLHF pairing core, extracted from dataset-exporter.server.ts.
 *
 * The exporter queries assistant messages (reward >= minReward, newest
 * first, capped at limit), resolves each message's preceding user prompt
 * and session channel, and hands the resolved rows here. This core owns
 * the assembly rule only — filter, cap, skip promptless messages, shape
 * records — as a pure function, so the rule is property-testable without
 * a database (same dependency-injection pattern as the
 * conversation-handler cores).
 *
 * Semantics mirror the exporter exactly, with one fix: the channel comes
 * from the session instead of the hardcoded "web_chat" the exporter used
 * for every record. Unknown sessions report "unknown" rather than a
 * wrong channel.
 *
 * Follow-up (not done here): the exporter still resolves the preceding
 * prompt with one query per message (N+1). The resolved-row shape admits
 * a batched implementation later without changing this core.
 */

export interface RlhfSourceMessage {
  sessionId: string;
  content: string;
  rewardScore: number | null;
  tokensUsed: number | null;
  createdAt: string;
  /** Latest user message in the session before `createdAt`, or null. */
  precedingPrompt: string | null;
  /** Session channel, or null when the session is unknown. */
  channel: string | null;
}

export interface RlhfPairedRecord {
  prompt: string;
  chosen: string;
  reward: number;
  sessionId: string;
  tokensUsed: number;
  channel: string;
}

export function pairRlhfRecords(args: {
  assistantMessages: RlhfSourceMessage[];
  minReward: number;
  limit: number;
}): RlhfPairedRecord[] {
  const records: RlhfPairedRecord[] = [];
  for (const msg of args.assistantMessages) {
    if (records.length >= args.limit) break;
    const reward = msg.rewardScore ?? 1.0;
    if (reward < args.minReward) continue;
    if (!msg.precedingPrompt) continue;
    records.push({
      prompt: msg.precedingPrompt,
      chosen: msg.content,
      reward,
      sessionId: msg.sessionId,
      tokensUsed: msg.tokensUsed ?? 0,
      channel: msg.channel ?? "unknown",
    });
  }
  return records;
}
