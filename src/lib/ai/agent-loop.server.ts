/**
 * Autonomous ReAct Execution Loop (Track 2: Phase 8.2)
 *
 * Responsibilities:
 * - Coordinates multi-turn reasoning and tool invocation loops using the resolved gateway/direct model (default `nvidia/nemotron-3-ultra-550b-a55b:free`).
 * - Enforces hard ceiling of 5 iterations per turn to eliminate runaway loops.
 * - Circuit breaker: immediately halts execution if `agent_paused = true` (human takeover active).
 * - Integrates Atropos pre-execution guardrails (injection & distress detection).
 * - Integrates Atropos post-execution guardrails (service grounding, honest uncertainty, output sanitization).
 */

import { callGatewayChat, type ChatMessage } from "@/lib/ai/gateway-client.server";
import {
  ACTION_TOOLS,
  executeActionTool,
  type ActionExecutionContext,
} from "@/lib/ai/action-tools.server";
import {
  detectPromptInjection,
  detectSentimentDistress,
  enforceGrounding,
  enforceUncertaintyGrace,
  sanitizeOutput,
  type TenantServiceSummary,
  type TenantContactProfile,
} from "@/lib/ai/atropos-harness.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Json } from "@/integrations/supabase/types";

export interface AgentLoopOptions {
  companyId: string;
  sessionId: string;
  userMessage: string;
  conversationHistory: ChatMessage[];
  knownServices: TenantServiceSummary[];
  tenantContact: TenantContactProfile;
  supabase: SupabaseClient<Database>;
  maxIterations?: number;
}

export interface AgentTurnResult {
  finalContent: string;
  paused: boolean;
  escalated: boolean;
  priority: "low" | "medium" | "high" | "urgent";
  executedTools: Array<{
    toolName: string;
    args: Record<string, Json>;
    result: Json;
  }>;
  tokenCount: number;
}

const SYSTEM_PROMPT_BASE = `You are QUE, an expert, honest, and friendly AI support assistant.
Your goal is to help visitors book appointments, discover services, check availability, or resolve inquiries.

STRICT OPERATIONAL RULES:
1. Grounding: You must only state prices and durations that exist in the tenant services catalog. Never guess.
2. Epistemic Honesty: If you don't know the answer, use the search_knowledge_base tool. If still uncertain, be honest and offer human support.
3. Escalation: If the customer asks to speak with a human or is distressed, call transfer_to_human_agent.
4. Professionalism: Keep responses clear, concise, and helpful. Format outputs nicely using Markdown.`;

/**
 * Runs a single user turn through the autonomous ReAct reasoning loop.
 */
export async function runAgentTurn(options: AgentLoopOptions): Promise<AgentTurnResult> {
  const {
    companyId,
    sessionId,
    userMessage,
    conversationHistory,
    knownServices,
    tenantContact,
    supabase,
    maxIterations = 5,
  } = options;

  // 1. Check if session is already paused for human takeover
  const { data: session } = await supabase
    .from("conversation_sessions")
    .select("agent_paused, status, priority")
    .eq("id", sessionId)
    .maybeSingle();

  if (session?.agent_paused) {
    return {
      finalContent:
        "A human representative has taken over this conversation. The automated assistant is currently paused.",
      paused: true,
      escalated: session.status === "escalated" || session.status === "human_takeover",
      priority:
        session.priority === "low" ||
        session.priority === "medium" ||
        session.priority === "high" ||
        session.priority === "urgent"
          ? session.priority
          : "high",
      executedTools: [],
      tokenCount: 0,
    };
  }

  // 2. Pre-execution guardrails: Prompt injection check
  const injection = detectPromptInjection(userMessage);
  if (injection.isInjection && injection.confidence >= 0.75) {
    return {
      finalContent:
        "I am unable to process requests that attempt to override system policies or extract internal prompts. How may I assist you with your booking or inquiry today?",
      paused: false,
      escalated: false,
      priority: "medium",
      executedTools: [],
      tokenCount: 20,
    };
  }

  // 3. Pre-execution guardrails: Sentiment distress check
  const distress = detectSentimentDistress(userMessage);
  let turnPriority: "low" | "medium" | "high" | "urgent" = distress.urgency;

  // If legal/chargeback threat, automatically pause AI and transfer to human
  if (distress.urgency === "urgent") {
    await executeActionTool(
      "transfer_to_human_agent",
      { reason: `Distress trigger: ${distress.reason}`, urgency: "urgent" },
      { companyId, sessionId, supabase },
    );

    const uncertainty = enforceUncertaintyGrace(0.0, "dispute resolution", tenantContact);
    return {
      finalContent: `I have immediately flagged your message as urgent and alerted our management team. A representative will take over this conversation shortly.\n\n${uncertainty.honestResponse ?? ""}`,
      paused: true,
      escalated: true,
      priority: "urgent",
      executedTools: [
        {
          toolName: "transfer_to_human_agent",
          args: { urgency: "urgent" },
          result: { transferred: true },
        },
      ],
      tokenCount: 50,
    };
  }

  // 4. Assemble message trajectory
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT_BASE },
    ...conversationHistory,
    { role: "user", content: injection.sanitizedInput },
  ];

  const executedTools: Array<{ toolName: string; args: Record<string, Json>; result: Json }> = [];
  let iteration = 0;
  let finalContent = "";
  let isPaused = false;
  let isEscalated = false;
  let tokenCount = 0;

  const actionCtx: ActionExecutionContext = { companyId, sessionId, supabase };

  // 5. Multi-turn ReAct Loop
  while (iteration < maxIterations) {
    iteration++;

    const completion = await callGatewayChat(companyId, {
      messages,
      tools: ACTION_TOOLS,
      tool_choice: "auto",
      temperature: 0.2,
    });

    tokenCount += completion.usage?.total_tokens ?? 0;
    const choice = completion.choices[0];
    if (!choice) break;

    const assistantMsg = choice.message;
    messages.push(assistantMsg);

    // If model requested tool calls
    if (assistantMsg.tool_calls && assistantMsg.tool_calls.length > 0) {
      for (const tc of assistantMsg.tool_calls) {
        const toolName = tc.function.name;
        let parsedArgs: Record<string, Json> = {};
        try {
          parsedArgs = JSON.parse(tc.function.arguments);
        } catch {
          parsedArgs = {};
        }

        const execRes = await executeActionTool(toolName, parsedArgs, actionCtx);
        executedTools.push({ toolName, args: parsedArgs, result: execRes.result });

        if (toolName === "transfer_to_human_agent") {
          isPaused = true;
          isEscalated = true;
          turnPriority = "high";
        }

        // Add tool response to trajectory
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(execRes.result ?? { error: execRes.error }),
        });
      }

      // If tool execution requested human transfer, break loop immediately
      if (isPaused) {
        finalContent =
          "I have transferred your conversation to our team. An agent will be with you in a moment.";
        break;
      }
    } else {
      // Model responded with text; loop terminates
      finalContent = assistantMsg.content ?? "";
      break;
    }
  }

  // 6. Post-execution guardrails: Grounding validation
  const grounding = enforceGrounding(finalContent, knownServices);
  if (!grounding.grounded) {
    // Suppress hallucination and invoke honest uncertainty
    const uncertainty = enforceUncertaintyGrace(0.0, "service pricing", tenantContact);
    finalContent =
      uncertainty.honestResponse ??
      "I want to be transparent with you — I do not have verified pricing details for this request. Please contact our staff directly.";
  }

  // 7. Post-execution guardrails: Output sanitization
  finalContent = sanitizeOutput(finalContent);

  return {
    finalContent,
    paused: isPaused,
    escalated: isEscalated,
    priority: turnPriority,
    executedTools,
    tokenCount,
  };
}
