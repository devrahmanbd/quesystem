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
import { queryAuthoritativeSlots } from "@/lib/availability-authority.server";
import { isCompanyLocalDate } from "@/lib/availability-contract";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Json } from "@/integrations/supabase/types";

/** Tool-call arguments arrive as untyped JSON: narrow to the expected scalar. */
function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export const ACTION_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "create_support_ticket",
      description:
        "Creates a formal support ticket when an issue cannot be resolved immediately or requires staff intervention.",
      parameters: {
        type: "object",
        properties: {
          customer_name: { type: "string", description: "Full name of the customer" },
          customer_email: { type: "string", description: "Email address for ticket updates" },
          customer_phone: { type: "string", description: "Phone number (optional)" },
          subject: { type: "string", description: "Short subject of the issue" },
          description: {
            type: "string",
            description: "Detailed description of the customer problem",
          },
          priority: {
            type: "string",
            enum: ["low", "medium", "high", "urgent"],
            description: "Urgency priority",
          },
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
          phone_e164: {
            type: "string",
            description: "Phone number in international or local format (e.g. +15551234567)",
          },
          preferred_window: {
            type: "string",
            description:
              "Preferred callback time window (e.g. 'Morning 9-11am' or 'Today after 3pm')",
          },
          reason: {
            type: "string",
            description: "Brief summary of what the customer wants to discuss",
          },
        },
        required: ["customer_name", "phone_e164"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ask_discovery_question",
      description:
        "Generates tailored qualification questions to help understand customer preferences before booking.",
      parameters: {
        type: "object",
        properties: {
          focus_area: {
            type: "string",
            description: "Specific topic area (e.g. 'styling', 'fitness_level', 'urgency')",
          },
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
          staff_id: {
            type: "string",
            description:
              "UUID of a specific staff member. When omitted, every staff member of the business is checked.",
          },
          date: { type: "string", description: "Target date in YYYY-MM-DD format" },
          party_size: { type: "integer", description: "Party size, 1 to 50. Defaults to 1." },
        },
        required: ["service_id", "date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_knowledge_base",
      description:
        "Searches the official company knowledge base for answers regarding policies, services, staff, and pricing.",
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
      description:
        "Immediately pauses the autonomous AI agent and transfers the conversation to a human operator.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string", description: "Reason why human assistance is required" },
          urgency: {
            type: "string",
            enum: ["medium", "high", "urgent"],
            description: "Escalation urgency level",
          },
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
  const cleaned = phone.replace(/[\s\-().]/g, "");
  return /^\+?[0-9]{7,15}$/.test(cleaned);
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export interface ActionExecutionContext {
  companyId: string;
  sessionId?: string;
  supabase: SupabaseClient<Database>;
}

/**
 * Executes an invoked tool call safely within the database transaction boundary.
 */
export async function executeActionTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: ActionExecutionContext,
): Promise<{ success: boolean; result: Json; error?: string }> {
  try {
    switch (toolName) {
      case "create_support_ticket": {
        const customer_name = asString(args.customer_name);
        const customer_email = asString(args.customer_email);
        const customer_phone = asString(args.customer_phone);
        const subject = asString(args.subject);
        const description = asString(args.description);
        const priority = asString(args.priority) ?? "medium";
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
            // The generated support_tickets Insert type is the colliding
            // PLATFORM shape (user_id/contact_email/message), not the tenant
            // shape this tool writes (see the migration note in
            // 20260910000000_ai_support_agent_tables.sql); the payload is
            // opaque to the checker. priority is TEXT in the DB although the
            // generated type claims number.
            priority,
            status: "open",
          } as never)
          .select("ticket_number, id")
          .single();

        if (error) throw error;
        // ticket_number is selected from support_tickets but is absent from
        // the generated Database Row type (stale types.ts): narrow the
        // returned row to the selected columns.
        const ticketRow = ticket as unknown as { ticket_number: string; id: string };
        return {
          success: true,
          result: {
            ticket_number: ticketRow.ticket_number,
            message: `Support ticket ${ticketRow.ticket_number} created successfully. Our team has been notified.`,
          },
        };
      }

      case "submit_callback_request": {
        const customer_name = asString(args.customer_name);
        const phone_e164 = asString(args.phone_e164);
        const preferred_window = asString(args.preferred_window);
        const reason = asString(args.reason);
        if (!customer_name || !phone_e164) {
          return {
            success: false,
            result: null,
            error: "Customer name and phone number are required",
          };
        }
        if (!isValidPhone(phone_e164)) {
          return {
            success: false,
            result: null,
            error: "Invalid phone format. Please provide a valid phone number.",
          };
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
            questions: questions.slice(0, 2).map((q) => ({ ...q })),
          },
        };
      }

      case "search_knowledge_base": {
        const query = asString(args.query) ?? "";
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
        const reason = asString(args.reason) ?? "Customer requested human operator";
        const urgency = asString(args.urgency) ?? "high";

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
            message:
              "Autonomous loop paused. Live human agent has been alerted and will respond in this chat momentarily.",
          },
        };
      }

      case "check_availability_slots": {
        // Authoritative slots only (TODO 8.1): every slot comes from
        // availability_slots_authoritative via the shared authority module
        // — the same evaluator the booking page uses. Invalid input fails
        // closed before any database call; nothing here may guess a time.
        const { service_id, staff_id, date } = args;
        // party_size arrives as untyped JSON: only a real number passes
        // (a numeric string such as "3" must fail closed, as before).
        const partySize: unknown = args.party_size ?? 1;
        if (!isUuid(service_id)) {
          return {
            success: false,
            result: null,
            error: "A valid service_id (UUID) is required to check availability.",
          };
        }
        if (typeof date !== "string" || !isCompanyLocalDate(date)) {
          return {
            success: false,
            result: null,
            error: "A valid date in YYYY-MM-DD format is required.",
          };
        }
        if (
          typeof partySize !== "number" ||
          !Number.isInteger(partySize) ||
          partySize < 1 ||
          partySize > 50
        ) {
          return {
            success: false,
            result: null,
            error: "party_size must be a whole number between 1 and 50.",
          };
        }
        if (staff_id !== undefined && staff_id !== null && !isUuid(staff_id)) {
          return {
            success: false,
            result: null,
            error: "staff_id must be a valid UUID when provided.",
          };
        }

        // The evaluator is per-staff. A named member is checked alone;
        // otherwise every staff member of this company is checked and the
        // results are merged with per-staff attribution.
        let staffList: { id: string; display_name: string | null }[];
        if (staff_id) {
          staffList = [{ id: staff_id, display_name: null }];
        } else {
          const { data: staff, error: staffError } = await ctx.supabase
            .from("staff_members")
            .select("id, display_name")
            .eq("company_id", ctx.companyId)
            .order("sort_order");
          if (staffError) throw staffError;
          staffList = staff ?? [];
        }

        const slotsByStaff: {
          staff_id: string;
          staff_name: string | null;
          slots: string[];
          schedule_version: number | null;
        }[] = [];
        for (const member of staffList) {
          const envelope = await queryAuthoritativeSlots(ctx.supabase, {
            companyId: ctx.companyId,
            serviceId: service_id,
            staffId: member.id,
            date,
            partySize,
          });
          slotsByStaff.push({
            staff_id: member.id,
            staff_name: member.display_name ?? null,
            slots: envelope.slots,
            schedule_version: envelope.scheduleVersion,
          });
        }
        const availableSlots = [...new Set(slotsByStaff.flatMap((s) => s.slots))].sort();
        return {
          success: true,
          result: {
            date,
            service_id,
            staff_id: staff_id ?? null,
            party_size: partySize,
            available_slots: availableSlots,
            slots_by_staff: slotsByStaff,
            schedule_version: slotsByStaff[0]?.schedule_version ?? null,
            message:
              staffList.length === 0
                ? "No staff members are configured for this business."
                : `Available appointment times for ${date}`,
          },
        };
      }

      default:
        return { success: false, result: null, error: `Unknown tool: ${toolName}` };
    }
  } catch (err) {
    return {
      success: false,
      result: null,
      error: err instanceof Error ? err.message || String(err) : String(err),
    };
  }
}
