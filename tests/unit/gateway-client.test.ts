/**
 * Gateway client tests: model/key resolution, gateway + direct modes,
 * fail-closed behavior, and the console probe. The OpenRouter client is
 * mocked (the gateway client delegates to it in direct mode); the real
 * secret-encryption helper is used for key round-trips.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/ai/openrouter-client.server", () => ({
  callOpenRouterChat: vi.fn(),
  generateNemotronEmbedding: vi.fn(),
  getOpenRouterApiKey: vi.fn(async () => "sk-or-test-key"),
  normalizeVector: (v: number[]) => {
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    if (norm === 0) return v.map(() => 0);
    return v.map((x) => x / norm);
  },
  cosineSimilarity: (a: number[], b: number[]) => {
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
  },
  DEFAULT_CHAT_MODEL: "nvidia/nemotron-3-ultra-550b-a55b:free",
  DEFAULT_EMBEDDING_MODEL: "nvidia/llama-nemotron-embed-vl-1b-v2:free",
}));

import { callOpenRouterChat, generateNemotronEmbedding } from "@/lib/ai/openrouter-client.server";
import { encryptSecret } from "@/lib/secret-encryption.server";
import {
  callGatewayChat,
  generateGatewayEmbedding,
  resolveAiConfig,
  testAiConnection,
  type AiSettingsReader,
  type ChatCompletionResponse,
  type CompanyAiSettingsRow,
} from "../../src/lib/ai/gateway-client.server";

const EMPTY_ROW: CompanyAiSettingsRow = {
  company_id: "c1",
  gateway_key_encrypted: null,
  gateway_key_prefix: null,
  chat_model: null,
  embedding_model: null,
  byo_provider: null,
  byo_base_url: null,
  credit_budget: null,
};

function fakeReader(overrides?: {
  row?: Partial<CompanyAiSettingsRow>;
  platform?: Record<string, string | null>;
}): AiSettingsReader {
  return {
    getCompanyAiSettings: vi.fn(async () =>
      overrides?.row ? { ...EMPTY_ROW, ...overrides.row } : null,
    ),
    getPlatformSetting: vi.fn(async (key: string) => overrides?.platform?.[key] ?? null),
  };
}

interface FetchInit {
  method?: string;
  headers: Record<string, string>;
  body?: string;
}

interface StubResponse {
  status: number;
  json: unknown;
  statusText?: string;
}

function stubFetch(
  handler: (url: string, init: FetchInit) => StubResponse | Promise<StubResponse>,
): {
  fetchImpl: typeof fetch;
  calls: Array<{ url: string; init: FetchInit }>;
} {
  const calls: Array<{ url: string; init: FetchInit }> = [];
  const fetchImpl = vi.fn(async (url: string, init: FetchInit) => {
    calls.push({ url, init });
    const res = await handler(url, init);
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      statusText: res.statusText ?? "OK",
      json: async () => res.json,
      text: async () => (typeof res.json === "string" ? res.json : JSON.stringify(res.json)),
    };
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const CHAT_PAYLOAD: ChatCompletionResponse = {
  id: "chatcmpl-1",
  model: "m",
  choices: [{ index: 0, message: { role: "assistant", content: "Hello" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("resolveAiConfig", () => {
  it("prefers the company row model over the platform setting over the constant", async () => {
    const env = { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" };
    const withRow = await resolveAiConfig("c1", {
      env: env,
      reader: fakeReader({
        row: { chat_model: "row-chat", embedding_model: "row-embed" },
        platform: {
          AI_DEFAULT_CHAT_MODEL: "platform-chat",
          AI_DEFAULT_EMBEDDING_MODEL: "platform-embed",
        },
      }),
    });
    expect(withRow.chatModel).toBe("row-chat");
    expect(withRow.embeddingModel).toBe("row-embed");

    const withPlatform = await resolveAiConfig("c1", {
      env: env,
      reader: fakeReader({
        platform: {
          AI_DEFAULT_CHAT_MODEL: "platform-chat",
          AI_DEFAULT_EMBEDDING_MODEL: "platform-embed",
        },
      }),
    });
    expect(withPlatform.chatModel).toBe("platform-chat");
    expect(withPlatform.embeddingModel).toBe("platform-embed");

    const withDefaults = await resolveAiConfig("c1", {
      env: env,
      reader: fakeReader(),
    });
    expect(withDefaults.chatModel).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(withDefaults.embeddingModel).toBe("nvidia/llama-nemotron-embed-vl-1b-v2:free");
  });

  it("uses the decrypted company key in gateway mode", async () => {
    const config = await resolveAiConfig("c1", {
      env: { AI_GATEWAY_URL: "http://gw:4000/", AI_GATEWAY_KEY: "sk-p" },
      reader: fakeReader({
        row: { gateway_key_encrypted: encryptSecret("sk-company-1") },
      }),
    });
    expect(config.mode).toBe("gateway");
    expect(config.baseUrl).toBe("http://gw:4000");
    expect(config.apiKey).toBe("sk-company-1");
    expect(config.keySource).toBe("company");
  });

  it("falls back to the platform gateway key when the company has none", async () => {
    const config = await resolveAiConfig("c1", {
      env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
      reader: fakeReader(),
    });
    expect(config.apiKey).toBe("sk-p");
    expect(config.keySource).toBe("platform");
  });

  it("fails closed when the gateway is configured but no key exists", async () => {
    await expect(
      resolveAiConfig("c1", {
        env: { AI_GATEWAY_URL: "http://gw:4000" },
        reader: fakeReader(),
      }),
    ).rejects.toThrow(/no gateway key/);
  });

  it("fails closed (no silent platform fallback) on an undecryptable company key", async () => {
    await expect(
      resolveAiConfig("c1", {
        env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
        reader: fakeReader({ row: { gateway_key_encrypted: "garbage" } }),
      }),
    ).rejects.toThrow(/cannot be decrypted/);
  });

  it("resolves direct mode when no gateway URL is set", async () => {
    const config = await resolveAiConfig("c1", {
      env: {},
      reader: fakeReader({
        platform: { AI_DEFAULT_CHAT_MODEL: "platform-chat" },
      }),
    });
    expect(config.mode).toBe("openrouter-direct");
    expect(config.baseUrl).toBe("https://openrouter.ai/api/v1");
    expect(config.apiKey).toBe("sk-or-test-key");
    expect(config.chatModel).toBe("platform-chat");
    expect(config.keySource).toBe("platform-setting");
  });
});

describe("callGatewayChat", () => {
  it("posts to the gateway with the virtual key and resolved model", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 200,
      json: CHAT_PAYLOAD,
    }));
    const res = await callGatewayChat(
      "c1",
      {
        messages: [{ role: "user", content: "hi" }],
        tools: [
          {
            type: "function",
            function: { name: "t", description: "d", parameters: {} },
          },
        ],
        tool_choice: "auto",
        temperature: 0.2,
      },
      {
        env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
        reader: fakeReader(),
        fetchImpl,
      },
    );
    expect(res.choices[0].message.content).toBe("Hello");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("http://gw:4000/chat/completions");
    expect(calls[0].init.headers.Authorization).toBe("Bearer sk-p");
    const body = JSON.parse(calls[0].init.body ?? "");
    expect(body.model).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(body.messages).toEqual([{ role: "user", content: "hi" }]);
    expect(body.tools).toHaveLength(1);
    expect(body.tool_choice).toBe("auto");
  });

  it("delegates to the OpenRouter client in direct mode with the resolved model", async () => {
    vi.mocked(callOpenRouterChat).mockResolvedValueOnce(CHAT_PAYLOAD);
    await callGatewayChat(
      "c1",
      { messages: [{ role: "user", content: "hi" }] },
      {
        env: {},
        reader: fakeReader({
          row: { chat_model: "row-chat" },
        }),
      },
    );
    expect(callOpenRouterChat).toHaveBeenCalledTimes(1);
    expect(vi.mocked(callOpenRouterChat).mock.calls[0][0].model).toBe("row-chat");
  });

  it("does not retry a 401 and surfaces the provider message without the key", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 401,
      json: { error: { message: "Incorrect API key" } },
    }));
    await expect(
      callGatewayChat(
        "c1",
        { messages: [{ role: "user", content: "hi" }] },
        {
          env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
          reader: fakeReader(),
          fetchImpl,
        },
      ),
    ).rejects.toThrow(/401/);
    expect(calls).toHaveLength(1);
  });

  it("retries a 500 once and then succeeds", async () => {
    let n = 0;
    const { fetchImpl, calls } = stubFetch(() => {
      n++;
      return n === 1
        ? { status: 500, json: { error: "boom" } }
        : { status: 200, json: CHAT_PAYLOAD };
    });
    const res = await callGatewayChat(
      "c1",
      { messages: [{ role: "user", content: "hi" }] },
      {
        env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
        reader: fakeReader(),
        fetchImpl,
      },
    );
    expect(res.choices[0].message.content).toBe("Hello");
    expect(calls).toHaveLength(2);
  });

  it("rejects an unexpected chat response shape", async () => {
    const { fetchImpl } = stubFetch(() => ({ status: 200, json: {} }));
    await expect(
      callGatewayChat(
        "c1",
        { messages: [{ role: "user", content: "hi" }] },
        {
          env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
          reader: fakeReader(),
          fetchImpl,
        },
      ),
    ).rejects.toThrow(/unexpected chat response shape/);
  });
});

describe("generateGatewayEmbedding", () => {
  it("posts to the gateway embeddings endpoint and L2-normalizes", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 200,
      json: { data: [{ embedding: [3, 4] }], model: "m", usage: {} },
    }));
    const vectors = await generateGatewayEmbedding("c1", ["hello"], {
      env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
      reader: fakeReader(),
      fetchImpl,
    });
    expect(vectors).toHaveLength(1);
    expect(vectors[0][0]).toBeCloseTo(0.6, 10);
    expect(vectors[0][1]).toBeCloseTo(0.8, 10);
    expect(calls[0].url).toBe("http://gw:4000/embeddings");
    expect(JSON.parse(calls[0].init.body ?? "").input).toEqual(["hello"]);
  });

  it("returns [] without a fetch for empty input", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({ status: 200, json: {} }));
    const vectors = await generateGatewayEmbedding("c1", [], {
      env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
      reader: fakeReader(),
      fetchImpl,
    });
    expect(vectors).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("delegates to the OpenRouter embedding fn in direct mode", async () => {
    vi.mocked(generateNemotronEmbedding).mockResolvedValueOnce([[0.6, 0.8]]);
    const vectors = await generateGatewayEmbedding("c1", ["hello"], {
      env: {},
      reader: fakeReader({ row: { embedding_model: "row-embed" } }),
    });
    expect(vectors).toEqual([[0.6, 0.8]]);
    expect(generateNemotronEmbedding).toHaveBeenCalledWith(["hello"], "row-embed");
  });
});

describe("testAiConnection", () => {
  it("reports gateway success with the sample reply", async () => {
    const { fetchImpl } = stubFetch((url) =>
      url.endsWith("/chat/completions")
        ? {
            status: 200,
            json: {
              ...CHAT_PAYLOAD,
              choices: [
                {
                  index: 0,
                  message: { role: "assistant", content: "PONG" },
                  finish_reason: "stop",
                },
              ],
            },
          }
        : {
            status: 200,
            json: { data: [{ embedding: [1, 0] }], model: "m", usage: {} },
          },
    );
    const result = await testAiConnection({
      env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
      reader: fakeReader(),
      fetchImpl,
    });
    expect(result.ok).toBe(true);
    expect(result.provider).toBe("gateway");
    expect(result.gatewayConfigured).toBe(true);
    expect(result.sampleResponse).toBe("PONG");
    expect(result.chatLatencyMs).toBeGreaterThanOrEqual(0);
  });

  it("reports failure without throwing when the gateway is unreachable", async () => {
    const result = await testAiConnection({
      env: { AI_GATEWAY_URL: "http://gw:4000", AI_GATEWAY_KEY: "sk-p" },
      reader: fakeReader(),
      fetchImpl: async () => {
        throw new Error("ECONNREFUSED");
      },
    });
    expect(result.ok).toBe(false);
    expect(result.provider).toBe("gateway");
    expect(result.error).toMatch(/ECONNREFUSED/);
  });

  it("probes the direct path when no gateway is configured", async () => {
    vi.mocked(callOpenRouterChat).mockResolvedValueOnce({
      ...CHAT_PAYLOAD,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "PONG" },
          finish_reason: "stop",
        },
      ],
    });
    vi.mocked(generateNemotronEmbedding).mockResolvedValueOnce([[1, 0]]);
    const result = await testAiConnection({
      env: {},
      reader: fakeReader(),
    });
    expect(result.ok).toBe(true);
    expect(result.provider).toBe("openrouter-direct");
    expect(result.gatewayConfigured).toBe(false);
    expect(result.sampleResponse).toBe("PONG");
  });
});
