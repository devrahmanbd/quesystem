/**
 * Knowledge Base Indexer (Track 2: RAG Knowledge Engine)
 *
 * Responsibilities:
 * - Aggregates tenant services, staff bios, and company FAQs/policies into structured knowledge chunks.
 * - Computes dense semantic vectors via OpenRouter's `nvidia/llama-nemotron-embed-vl-1b-v2:free`.
 * - Upserts knowledge vectors into `company_knowledge_base` with publication status.
 */

import { generateGatewayEmbedding } from "@/lib/ai/gateway-client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface KnowledgeItemInput {
  title: string;
  content: string;
  category: "service" | "staff" | "policy" | "faq" | "general";
}

export interface IndexedKnowledgeItem {
  id?: string;
  company_id: string;
  title: string;
  content: string;
  category: string;
  embedding: number[];
  is_published: boolean;
}

/**
 * Formats a service record into an indexable knowledge chunk.
 */
export function formatServiceKnowledgeChunk(service: {
  name: string;
  description?: string | null;
  price_cents: number;
  duration_minutes: number;
}): KnowledgeItemInput {
  const priceDollars = (service.price_cents / 100).toFixed(2);
  const desc = service.description ? ` Description: ${service.description}` : "";
  return {
    title: `Service: ${service.name}`,
    content: `Service Name: ${service.name}. Price: $${priceDollars}. Duration: ${service.duration_minutes} minutes.${desc}`,
    category: "service",
  };
}

/**
 * Formats a staff profile into an indexable knowledge chunk.
 */
export function formatStaffKnowledgeChunk(staff: {
  name: string;
  bio?: string | null;
  role?: string | null;
}): KnowledgeItemInput {
  const bio = staff.bio ? ` Bio: ${staff.bio}` : "";
  const role = staff.role ? ` Role: ${staff.role}.` : "";
  return {
    title: `Staff Member: ${staff.name}`,
    content: `Staff Member: ${staff.name}.${role}${bio}`,
    category: "staff",
  };
}

/**
 * Formats policy or FAQ into an indexable knowledge chunk.
 */
export function formatFaqKnowledgeChunk(faq: {
  question: string;
  answer: string;
  category?: string;
}): KnowledgeItemInput {
  return {
    title: `FAQ: ${faq.question}`,
    content: `Question: ${faq.question}\nAnswer: ${faq.answer}`,
    category: "faq",
  };
}

/**
 * Generates vector embeddings and prepares knowledge records for insertion.
 */
export async function prepareKnowledgeRecords(
  companyId: string,
  items: KnowledgeItemInput[],
): Promise<IndexedKnowledgeItem[]> {
  if (items.length === 0) return [];

  const textPayloads = items.map((it) => `${it.title}\n${it.content}`);
  const embeddings = await generateGatewayEmbedding(companyId, textPayloads);

  return items.map((item, idx) => ({
    company_id: companyId,
    title: item.title,
    content: item.content,
    category: item.category,
    embedding: embeddings[idx] ?? [],
    is_published: true,
  }));
}

/**
 * Automatically indexes all services and staff for a tenant.
 */
export async function indexTenantCatalog(
  supabaseClient: SupabaseClient<Database>,
  companyId: string,
): Promise<{ indexedServices: number; indexedStaff: number }> {
  // 1. Fetch published services
  const { data: services, error: sErr } = await supabaseClient
    .from("services")
    .select("name, description, price_cents, duration_minutes")
    .eq("company_id", companyId);

  if (sErr) throw sErr;

  // 2. Fetch staff members
  const { data: staff, error: stErr } = await supabaseClient
    .from("staff_members")
    .select("name, bio, role")
    .eq("company_id", companyId);

  if (stErr) throw stErr;

  const chunks: KnowledgeItemInput[] = [];

  for (const s of services ?? []) {
    chunks.push(formatServiceKnowledgeChunk(s));
  }

  // staff_members has no `name` column in the generated Database Row type
  // (stale types.ts): narrow the selected rows to the shape the chunk
  // formatter consumes.
  const staffRows = (staff ?? []) as unknown as Array<{
    name: string;
    bio: string | null;
    role: string | null;
  }>;
  for (const st of staffRows) {
    chunks.push(formatStaffKnowledgeChunk(st));
  }

  if (chunks.length === 0) {
    return { indexedServices: 0, indexedStaff: 0 };
  }

  const prepared = await prepareKnowledgeRecords(companyId, chunks);

  // Insert into company_knowledge_base
  const { error: insErr } = await supabaseClient.from("company_knowledge_base").insert(prepared);

  if (insErr) throw insErr;

  return {
    indexedServices: (services ?? []).length,
    indexedStaff: (staff ?? []).length,
  };
}
