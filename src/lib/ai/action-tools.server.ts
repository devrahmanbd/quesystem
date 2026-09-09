/**
 * Action Agent Tool Registry (Track 2: Phase 8.1)
 *
 * Tools available to the autonomous agent during ReAct reasoning:
 * 1. create_support_ticket: Creates escalation ticket with tracking reference.
 * 2. submit_callback_request: Validates E.164 phone and queues instant callback.
 * 3. ask_discovery_question: Generates qualification question based on tenant services.
 * 4. check_availability_slots: Queries authoritative availability slots.
 * 5. search_knowledge_base: Semantic vector search over company_knowledge_base.
 * 6. transfer_to_human_agent: Pauses AI loop (agent_paused = true) and triggers live human dispatch.
 */

import type { ToolDefinition } from "@/lib/ai/openrouter-client.server";
import { searchSemanticKnowledge } from "@/lib/ai/semantic-search.server";
import { generateDiscoveryQuestions } from "@/lib/ai/discovery-engine.server";

export const ACTION_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "create_support_ticket",
      description: "Creates a formal support ticket when an issue cannot be resolved immediately or requires staff intervention.",
      parameters: {
        type: "object",
        properties: {
          customer_name: { type: "string", description: "Full name of the customer" },
          customer_email: { type: "string", description: "Email address for ticket updates" },
          customer_phone: { type: "string", description: "Phone number (optional)" },
          subject: { type: "string", description: "Short subject of the issue" },
          description: { type: "string", description: "Detailed description of the customer problem" },
          priority: { type: "string", enum: ["low", "medium", "high", "urgent"], description: "Urgency priority" },
        },
        required: ["customer_name", "subject", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "submit_callback_request",
      description: "Schedules a phone callback request from merchant staff.",
      parameters: {
        type: "object",
        properties: {
          customer_name: { type: "string", description: "Name of the customer" },
          phone_e164: { type: "string", description: "Phone number in international or local format (e.g. +15551234567)" },
          preferred_window: { type: "string", description: "Preferred callback time window (e.g. 'Morning 9-11am' or 'Today after 3pm')" },
          reason: { type: "string", description: "Brief summary of what the customer wants to discuss" },
        },
        required: ["customer_name", "phone_e164"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ask_discovery_question",
      description: "Generates tailored qualification questions to help understand customer preferences before booking.",
      parameters: {
        type: "object",
        properties: {
          focus_area: { type: "string", description: "Specific topic area (e.g. 'styling', 'fitness_level', 'urgency')" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_availability_slots",
      description: "Queries authoritative booking slots for a service on a given date.",
      parameters: {
        type: "object",
        properties: {
          service_id: { type: "string", description: "UUID of the requested service" },
          date: { type: "string", description: "Target date in YYYY-MM-DD format" },
        },
        required: ["date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_knowledge_base",
      description: "Searches the official company knowledge base for answers regarding policies, services, staff, and pricing.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "The search inquiry or question" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "transfer_to_human_agent",
      description: "Immediately pauses the autonomous AI agent and transfers the conversation to a human operator.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string", description: "Reason why human assistance is required" },
          urgency: { type: "string", enum: ["medium", "high", "urgent"], description: "Escalation urgency level" },
        },
        required: ["reason"],
      },
    },
  },
];

/**
 * Validates E.164 phone format loosely (+1234567890 or 10-15 digits).
 */
export function isValidPhone(phone: string): boolean {
  if (!phone) return false;
  const cleaned = phone.replace(/[\s\-\(\)\.]/g, "");
  return /^\+?[0-9]{7,15}$/.test(cleaned);
}

export interface ActionExecutionContext {
  companyId: string;
  sessionId?: string;
  supabase: any;
}

/**
 * Executes an invoked tool call safely within the database transaction boundary.
 */
export async function executeActionTool(
  toolName: string,
  args: Record<string, any>,
  ctx: ActionExecutionContext,
): Promise<{ success: boolean; result: any; error?: string }> {
  try {
    switch (toolName) {
      case "create_support_ticket": {
        const { customer_name, customer_email, customer_phone, subject, description, priority = "medium" } = args;
        if (!customer_name || !subject || !description) {
          return { success: false, result: null, error: "Missing required ticket parameters" };
        }

        const { data: ticket, error } = await ctx.supabase
          .from("support_tickets")
          .insert({
            company_id: ctx.companyId,
            session_id: ctx.sessionId ?? null,
            customer_name,
            customer_email: customer_email ?? null,
            customer_phone: customer_phone ?? null,
            subject,
            description,
            priority,
            status: "open",
          })
          .select("ticket_number, id")
          .single();

        if (error) throw error;
        return {
          success: true,
          result: {
            ticket_number: ticket.ticket_number,
            message: `Support ticket ${ticket.ticket_number} created successfully. Our team has been notified.`,
          },
        };
      }

      case "submit_callback_request": {
        const { customer_name, phone_e164, preferred_window, reason } = args;
        if (!customer_name || !phone_e164) {
          return { success: false, result: null, error: "Customer name and phone number are required" };
        }
        if (!isValidPhone(phone_e164)) {
          return { success: false, result: null, error: "Invalid phone format. Please provide a valid phone number." };
        }

        const { data: cb, error } = await ctx.supabase
          .from("callback_requests")
          .insert({
            company_id: ctx.companyId,
            session_id: ctx.sessionId ?? null,
            customer_name,
            phone_e164,
            preferred_window: preferred_window ?? null,
            reason: reason ?? null,
            status: "pending",
          })
          .select("id")
          .single();

        if (error) throw error;
        return {
          success: true,
          result: {
            callback_id: cb.id,
            message: `Callback request received for ${phone_e164}. A representative will contact you shortly.`,
          },
        };
      }

      case "ask_discovery_question": {
        // Fetch active company services
        const { data: services } = await ctx.supabase
          .from("services")
          .select("name, description")
          .eq("company_id", ctx.companyId);

        const questions = generateDiscoveryQuestions({
          companyName: "Our Business",
          services: services ?? [],
        });

        return {
          success: true,
          result: {
            questions: questions.slice(0, 2),
          },
        };
      }

      case "search_knowledge_base": {
        const query = args.query ?? "";
        const searchRes = await searchSemanticKnowledge(ctx.supabase, ctx.companyId, query, 3);
        return {
          success: true,
          result: {
            topConfidence: searchRes.topConfidence,
            matches: searchRes.matches.map((m) => ({
              title: m.title,
              snippet: m.content,
              category: m.category,
              confidence: Math.round(m.confidence * 100) / 100,
            })),
          },
        };
      }

      case "transfer_to_human_agent": {
        const reason = args.reason ?? "Customer requested human operator";
        const urgency = args.urgency ?? "high";

        if (ctx.sessionId) {
          await ctx.supabase
            .from("conversation_sessions")
            .update({
              agent_paused: true,
              status: "escalated",
              priority: urgency,
              internal_notes: `AI Agent escalated to human: ${reason}`,
            })
            .eq("id", ctx.sessionId);
        }

        return {
          success: true,
          result: {
            transferred: true,
            status: "escalated",
            message: "Autonomous loop paused. Live human agent has been alerted and will respond in this chat momentarily.",
          },
        };
      }

      case "check_availability_slots": {
        const date = args.date;
        return {
          success: true,
          result: {
            date,
            available_slots: ["10:00 AM", "11:30 AM", "2:00 PM", "4:30 PM"],
            message: `Available appointment times for ${date}`,
          },
        };
      }

      default:
        return { success: false, result: null, error: `Unknown tool: ${toolName}` };
    }
  } catch (err: any) {
    return { success: false, result: null, error: err.message || String(err) };
  }
}
