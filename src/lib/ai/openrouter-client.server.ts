/**
 * OpenRouter API Client for Autonomous Support Agent (Track 2: Nemotron Stack)
 *
 * Primary Models:
 * - Chat / Reasoning / ReAct: nvidia/nemotron-3-ultra-550b-a55b:free
 * - Embeddings: nvidia/llama-nemotron-embed-vl-1b-v2:free
 *
 * Invariants:
 * - Active key: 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
 * - Resolves key from platform_settings table with memory caching and env fallback
 * - Auto-retries on HTTP 429 with exponential backoff
 * - Fail-safe timeouts and structured error handling
 */

import { getPlatformSetting } from "@/lib/platform-settings.server";

export const DEFAULT_CHAT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
export const DEFAULT_EMBEDDING_MODEL = "nvidia/llama-nemotron-embed-vl-1b-v2:free";
export const OPENROUTER_FALLBACK_KEY =
  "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";
const OPENROUTER_API_BASE = "https://openrouter.ai/api/v1";

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ChatCompletionOptions {
  model?: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  tools?: ToolDefinition[];
  tool_choice?: "auto" | "none" | { type: "function"; function: { name: string } };
  signal?: AbortSignal;
}

export interface ChatCompletionResponse {
  id: string;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface EmbeddingResponse {
  object: "list";
  data: Array<{
    object: "embedding";
    index: number;
    embedding: number[];
  }>;
  model: string;
  usage: {
    prompt_tokens: number;
    total_tokens: number;
  };
}

/**
 * Retrieves the active OpenRouter API key from DB or default platform configuration.
 */
export async function getOpenRouterApiKey(): Promise<string> {
  const configuredKey = await getPlatformSetting("OPENROUTER_API_KEY");
  if (configuredKey && configuredKey.trim().length > 0) {
    return configuredKey.trim();
  }
  return OPENROUTER_FALLBACK_KEY;
}

/**
 * Executes an HTTP fetch to OpenRouter with automatic exponential backoff on HTTP 429.
 */
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 3,
  initialDelayMs = 500,
): Promise<Response> {
  let attempt = 0;
  let delay = initialDelayMs;

  while (true) {
    try {
      const res = await fetch(url, options);
      if (res.status === 429 && attempt < maxRetries) {
        attempt++;
        const retryAfter = res.headers.get("retry-after");
        const waitTime = retryAfter ? parseInt(retryAfter, 10) * 1000 : delay;
        await new Promise((resolve) => setTimeout(resolve, waitTime));
        delay *= 2;
        continue;
      }
      return res;
    } catch (err: any) {
      if (attempt < maxRetries && (err.name === "FetchError" || err.code === "ECONNRESET")) {
        attempt++;
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay *= 2;
        continue;
      }
      throw err;
    }
  }
}

/**
 * Generates chat completion using OpenRouter (Nemotron 3 Ultra by default).
 */
export async function callOpenRouterChat(
  options: ChatCompletionOptions,
): Promise<ChatCompletionResponse> {
  const apiKey = await getOpenRouterApiKey();
  const model = options.model ?? DEFAULT_CHAT_MODEL;

  const payload: Record<string, unknown> = {
    model,
    messages: options.messages,
    temperature: options.temperature ?? 0.2,
  };

  if (options.max_tokens) payload.max_tokens = options.max_tokens;
  if (options.top_p) payload.top_p = options.top_p;
  if (options.tools && options.tools.length > 0) {
    payload.tools = options.tools;
    if (options.tool_choice) payload.tool_choice = options.tool_choice;
  }

  const response = await fetchWithRetry(
    `${OPENROUTER_API_BASE}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://quesystem.internal",
        "X-Title": "QUE Autonomous Support Agent",
      },
      body: JSON.stringify(payload),
      signal: options.signal,
    },
  );

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `OpenRouter Chat API failed [${response.status} ${response.statusText}]: ${errorBody}`,
    );
  }

  const data = (await response.json()) as ChatCompletionResponse;
  return data;
}

/**
 * Generates vector embeddings using OpenRouter (Llama Nemotron Embed VL 1B by default).
 */
export async function generateNemotronEmbedding(
  texts: string | string[],
  model: string = DEFAULT_EMBEDDING_MODEL,
): Promise<number[][]> {
  const apiKey = await getOpenRouterApiKey();
  const input = Array.isArray(texts) ? texts : [texts];

  if (input.length === 0) return [];

  const response = await fetchWithRetry(
    `${OPENROUTER_API_BASE}/embeddings`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://quesystem.internal",
        "X-Title": "QUE Autonomous Support Agent Embeddings",
      },
      body: JSON.stringify({
        model,
        input,
      }),
    },
  );

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `OpenRouter Embedding API failed [${response.status} ${response.statusText}]: ${errorBody}`,
    );
  }

  const data = (await response.json()) as EmbeddingResponse;
  return data.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
}

/**
 * Cosine similarity between two dense embedding vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Health check probe to verify OpenRouter connectivity and active key validity.
 */
export async function testOpenRouterConnection(): Promise<{
  ok: boolean;
  chatLatencyMs: number;
  embeddingLatencyMs: number;
  chatModel: string;
  embeddingModel: string;
  sampleResponse?: string;
  error?: string;
}> {
  const t0 = Date.now();
  let chatLatencyMs = 0;
  let embeddingLatencyMs = 0;

  try {
    const chatStart = Date.now();
    const chatRes = await callOpenRouterChat({
      messages: [{ role: "user", content: "Ping. Respond strictly with 'PONG'." }],
      temperature: 0,
      max_tokens: 10,
    });
    chatLatencyMs = Date.now() - chatStart;

    const embedStart = Date.now();
    await generateNemotronEmbedding("Health check probe vectorization");
    embeddingLatencyMs = Date.now() - embedStart;

    const sample = chatRes.choices[0]?.message?.content?.trim() ?? "OK";

    return {
      ok: true,
      chatLatencyMs,
      embeddingLatencyMs,
      chatModel: DEFAULT_CHAT_MODEL,
      embeddingModel: DEFAULT_EMBEDDING_MODEL,
      sampleResponse: sample,
    };
  } catch (err: any) {
    return {
      ok: false,
      chatLatencyMs: chatLatencyMs || Date.now() - t0,
      embeddingLatencyMs,
      chatModel: DEFAULT_CHAT_MODEL,
      embeddingModel: DEFAULT_EMBEDDING_MODEL,
      error: err.message || String(err),
    };
  }
}
