/**
 * Hardened Unit Tests for OpenRouter Client (Track 2: Nemotron Stack)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock platform settings server
vi.mock("@/lib/platform-settings.server", () => ({
  getPlatformSetting: vi.fn(),
}));

import { getPlatformSetting } from "@/lib/platform-settings.server";
import {
  callOpenRouterChat,
  streamOpenRouterChat,
  generateNemotronEmbedding,
  cosineSimilarity,
  normalizeVector,
  testOpenRouterConnection,
  getOpenRouterApiKey,
  resetCircuitBreaker,
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBEDDING_MODEL,
} from "../../src/lib/ai/openrouter-client.server";

describe("OpenRouter Client - Key Resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCircuitBreaker();
  });

  it("returns configured key from platform_settings when available", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("sk-or-custom-key-12345");
    const key = await getOpenRouterApiKey();
    expect(key).toBe("sk-or-custom-key-12345");
  });

  it("throws a clear error when no key is configured", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue(null);
    await expect(getOpenRouterApiKey()).rejects.toThrow(/not configured/);
  });

  it("throws a clear error when the configured key is blank", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("   ");
    await expect(getOpenRouterApiKey()).rejects.toThrow(/not configured/);
  });
});

describe("OpenRouter Client - Chat Completion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCircuitBreaker();
  });

  it("constructs proper payload and handles successful chat completion", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("test-key");

    const mockResponse = {
      id: "gen-123",
      model: DEFAULT_CHAT_MODEL,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "Hello! How can I assist you with your booking?" },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 15, completion_tokens: 10, total_tokens: 25 },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    } as unknown as Response);

    const result = await callOpenRouterChat({
      messages: [{ role: "user", content: "Hi" }],
      temperature: 0.3,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, req] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(req?.method).toBe("POST");
    expect(new Headers(req?.headers).get("Authorization")).toBe("Bearer test-key");

    const body = JSON.parse(req?.body as string);
    expect(body.model).toBe(DEFAULT_CHAT_MODEL);
    expect(body.temperature).toBe(0.3);
    expect(body.messages).toHaveLength(1);
    expect(result.choices[0].message.content).toBe(
      "Hello! How can I assist you with your booking?",
    );
  });

  it("throws descriptive error when API returns non-200", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("test-key");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      text: async () => '{"error": "Invalid API key"}',
    } as unknown as Response);

    await expect(
      callOpenRouterChat({
        messages: [{ role: "user", content: "Hi" }],
      }),
    ).rejects.toThrow(/OpenRouter Chat API failed \[401 Unauthorized\]/);
  });
});

describe("OpenRouter Client - Streaming SSE", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCircuitBreaker();
  });

  it("streams tokens progressively via SSE protocol", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("test-key");

    const sseChunks = [
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"!"}}]}\n\n',
      "data: [DONE]\n\n",
    ];

    let chunkIndex = 0;
    const mockStream = {
      getReader: () => ({
        read: async () => {
          if (chunkIndex < sseChunks.length) {
            const encoded = new TextEncoder().encode(sseChunks[chunkIndex++]);
            return { done: false, value: encoded };
          }
          return { done: true, value: undefined };
        },
        releaseLock: () => {},
      }),
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: mockStream,
    } as unknown as Response);

    const tokens: string[] = [];
    for await (const chunk of streamOpenRouterChat({
      messages: [{ role: "user", content: "Hi" }],
    })) {
      if (chunk.content) tokens.push(chunk.content);
    }

    expect(tokens.join("")).toBe("Hello!");
  });
});

describe("OpenRouter Client - Circuit Breaker & Resilience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCircuitBreaker();
  });

  it("trips circuit breaker after consecutive 500 failures", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("test-key");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        ({
          ok: false,
          status: 500,
          statusText: "Internal Server Error",
          text: async () => "Internal error",
        }) as unknown as Response,
    );

    // Attempt calls to trip circuit breaker (max 5 failures)
    for (let i = 0; i < 5; i++) {
      try {
        await callOpenRouterChat({
          messages: [{ role: "user", content: "Test" }],
          timeoutMs: 1000,
        });
      } catch {
        // Expected failures
      }
    }

    // Sixth call should immediately trip circuit breaker without network call
    const networkCallsBefore = fetchSpy.mock.calls.length;
    await expect(
      callOpenRouterChat({
        messages: [{ role: "user", content: "Test" }],
      }),
    ).rejects.toThrow(/OpenRouter circuit breaker is OPEN/);

    expect(fetchSpy.mock.calls.length).toBe(networkCallsBefore);
  });
});

describe("OpenRouter Client - Embeddings & Cosine Similarity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCircuitBreaker();
  });

  it("normalizes vectors to unit length", () => {
    const raw = [3, 4];
    const norm = normalizeVector(raw);
    expect(norm[0]).toBeCloseTo(0.6);
    expect(norm[1]).toBeCloseTo(0.8);
    const length = Math.sqrt(norm[0] * norm[0] + norm[1] * norm[1]);
    expect(length).toBeCloseTo(1.0);
  });

  it("computes cosine similarity accurately", () => {
    const v1 = [1, 0, 0];
    const v2 = [1, 0, 0];
    expect(cosineSimilarity(v1, v2)).toBeCloseTo(1.0);

    const v3 = [0, 1, 0];
    expect(cosineSimilarity(v1, v3)).toBeCloseTo(0.0);

    const v4 = [0.7071, 0.7071];
    const v5 = [1, 0];
    expect(cosineSimilarity(v4, v5)).toBeCloseTo(0.7071, 3);
  });

  it("handles empty embedding input without network call", async () => {
    const res = await generateNemotronEmbedding([]);
    expect(res).toEqual([]);
  });

  it("generates embeddings and orders them by index", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("test-key");

    const mockResponse = {
      object: "list",
      data: [
        { object: "embedding", index: 1, embedding: [0, 1] },
        { object: "embedding", index: 0, embedding: [1, 0] },
      ],
      model: DEFAULT_EMBEDDING_MODEL,
      usage: { prompt_tokens: 10, total_tokens: 10 },
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    } as unknown as Response);

    const result = await generateNemotronEmbedding(["hello", "world"]);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual([1, 0]); // Index 0 sorted first
    expect(result[1]).toEqual([0, 1]); // Index 1
  });
});

describe("OpenRouter Client - Health Check Probe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCircuitBreaker();
  });

  it("returns ok: true when both chat and embedding probes succeed", async () => {
    vi.mocked(getPlatformSetting).mockResolvedValue("test-key");

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: "chat-probe",
          model: DEFAULT_CHAT_MODEL,
          choices: [
            { index: 0, message: { role: "assistant", content: "PONG" }, finish_reason: "stop" },
          ],
        }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          object: "list",
          data: [{ object: "embedding", index: 0, embedding: [0.1, 0.2, 0.3] }],
          model: DEFAULT_EMBEDDING_MODEL,
          usage: { prompt_tokens: 5, total_tokens: 5 },
        }),
      } as unknown as Response);

    const probe = await testOpenRouterConnection();
    expect(probe.ok).toBe(true);
    expect(probe.sampleResponse).toBe("PONG");
    expect(probe.chatLatencyMs).toBeGreaterThanOrEqual(0);
    expect(probe.embeddingLatencyMs).toBeGreaterThanOrEqual(0);
  });
});
