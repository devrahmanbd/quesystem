/**
 * Semantic Vector Matcher & Cosine Search Engine (Track 2: RAG Knowledge Engine)
 *
 * Responsibilities:
 * - Computes dense embedding vector for the incoming customer query.
 * - Performs cosine similarity comparison against indexed company_knowledge_base rows.
 * - Returns top-k relevant knowledge chunks with source attribution and confidence score.
 */

import { generateGatewayEmbedding, cosineSimilarity } from "@/lib/ai/gateway-client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface SemanticMatchResult {
  id: string;
  title: string;
  content: string;
  category: string;
  confidence: number;
}

/**
 * Searches the tenant knowledge base for the top-k most relevant semantic chunks.
 */
export async function searchSemanticKnowledge(
  supabaseClient: SupabaseClient<Database>,
  companyId: string,
  query: string,
  limit = 4,
): Promise<{ matches: SemanticMatchResult[]; topConfidence: number }> {
  if (!query || query.trim().length === 0) {
    return { matches: [], topConfidence: 0.0 };
  }

  // 1. Generate dense query embedding vector
  const [queryVector] = await generateGatewayEmbedding(companyId, [query.trim()]);
  if (!queryVector || queryVector.length === 0) {
    return { matches: [], topConfidence: 0.0 };
  }

  // 2. Query published knowledge chunks for this company
  const { data: rows, error } = await supabaseClient
    .from("company_knowledge_base")
    .select("id, title, content, category, embedding")
    .eq("company_id", companyId)
    .eq("is_published", true);

  if (error) throw error;
  if (!rows || rows.length === 0) {
    return { matches: [], topConfidence: 0.0 };
  }

  // 3. Compute cosine similarity for each candidate
  const scored = rows
    .map((row) => {
      let embedding: number[] = [];
      if (Array.isArray(row.embedding)) {
        embedding = row.embedding as number[];
      } else if (typeof row.embedding === "string") {
        try {
          embedding = JSON.parse(row.embedding);
        } catch {
          embedding = [];
        }
      }

      const score = cosineSimilarity(queryVector, embedding);
      return {
        id: row.id,
        title: row.title,
        content: row.content,
        category: row.category,
        confidence: score,
      };
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit);

  const topConfidence = scored.length > 0 ? scored[0].confidence : 0.0;

  return {
    matches: scored,
    topConfidence,
  };
}
