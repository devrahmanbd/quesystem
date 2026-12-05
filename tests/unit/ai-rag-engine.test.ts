/**
 * Phase 7 Unit Tests: RAG Knowledge Engine, Semantic Search & Discovery
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock gateway embedding generator (RAG routes through the gateway)
vi.mock("@/lib/ai/gateway-client.server", () => ({
  generateGatewayEmbedding: vi.fn(),
  cosineSimilarity: vi.fn((a: number[], b: number[]) => {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0,
      normA = 0,
      normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }),
}));

import { generateGatewayEmbedding } from "@/lib/ai/gateway-client.server";
import {
  formatServiceKnowledgeChunk,
  formatStaffKnowledgeChunk,
  formatFaqKnowledgeChunk,
  prepareKnowledgeRecords,
  indexTenantCatalog,
} from "../../src/lib/ai/knowledge-indexer.server";
import { searchSemanticKnowledge } from "../../src/lib/ai/semantic-search.server";
import { generateDiscoveryQuestions } from "../../src/lib/ai/discovery-engine.server";

describe("RAG Engine — Knowledge Base Indexer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("formats service records into clean semantic knowledge chunks", () => {
    const chunk = formatServiceKnowledgeChunk({
      name: "Signature Balayage",
      description: "Hand-painted highlights for natural dimension",
      price_cents: 18000,
      duration_minutes: 120,
    });

    expect(chunk.title).toBe("Service: Signature Balayage");
    expect(chunk.content).toContain("Price: $180.00");
    expect(chunk.content).toContain("Duration: 120 minutes");
    expect(chunk.content).toContain("Hand-painted highlights");
    expect(chunk.category).toBe("service");
  });

  it("formats staff profile records into clean semantic knowledge chunks", () => {
    const chunk = formatStaffKnowledgeChunk({
      name: "Elena Rostova",
      role: "Senior Color Specialist",
      bio: "10+ years European styling experience",
    });

    expect(chunk.title).toBe("Staff Member: Elena Rostova");
    expect(chunk.content).toContain("Role: Senior Color Specialist");
    expect(chunk.content).toContain("10+ years European styling experience");
    expect(chunk.category).toBe("staff");
  });

  it("prepares records and calls embedding generator", async () => {
    vi.mocked(generateGatewayEmbedding).mockResolvedValueOnce([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);

    const items = [
      { title: "T1", content: "C1", category: "faq" as const },
      { title: "T2", content: "C2", category: "policy" as const },
    ];

    const prepared = await prepareKnowledgeRecords("comp-1", items);
    expect(prepared).toHaveLength(2);
    expect(prepared[0].company_id).toBe("comp-1");
    expect(prepared[0].embedding).toEqual([0.1, 0.2]);
    expect(prepared[1].embedding).toEqual([0.3, 0.4]);
  });
});

describe("RAG Engine — Semantic Vector Search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes cosine similarities and returns top-k ordered matches", async () => {
    // Mock query embedding: unit vector [1, 0]
    vi.mocked(generateGatewayEmbedding).mockResolvedValueOnce([[1, 0]]);

    const mockRows = [
      {
        id: "k1",
        title: "Cancellation Policy",
        content: "Free cancellation up to 24h",
        category: "policy",
        embedding: [0.9, 0.1],
      },
      {
        id: "k2",
        title: "Pricing Guide",
        content: "Prices start at $40",
        category: "faq",
        embedding: [0.2, 0.8],
      },
    ];

    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: mockRows, error: null }),
          }),
        }),
      }),
    };

    const result = await searchSemanticKnowledge(
      mockSupabase,
      "comp-1",
      "How do I cancel my appointment?",
      2,
    );

    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].id).toBe("k1"); // Higher cosine similarity to [1, 0]
    expect(result.topConfidence).toBeGreaterThan(0.85);
  });
});

describe("RAG Engine — Product Discovery Engine", () => {
  it("generates beauty/salon qualification questions when salon services are present", () => {
    const questions = generateDiscoveryQuestions({
      companyName: "Luxe Hair Loft",
      services: [{ name: "Women's Haircut" }, { name: "Full Foil Color" }],
    });

    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0].focusArea).toBe("Styling Goals");
    expect(questions[0].suggestedOptions).toContain("Color / Balayage");
  });

  it("generates fitness qualification questions when studio classes are present", () => {
    const questions = generateDiscoveryQuestions({
      companyName: "Core Pilates",
      services: [{ name: "Reformer Pilates Intro" }],
    });

    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0].focusArea).toBe("Experience Level");
    expect(questions[0].suggestedOptions).toContain("First Time / Beginner");
  });

  it("generates fallback general discovery questions for generic services", () => {
    const questions = generateDiscoveryQuestions({
      companyName: "Acme Services",
      services: [{ name: "Standard Assessment" }],
    });

    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0].focusArea).toBe("Service Selection");
  });
});
