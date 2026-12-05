/**
 * OpenRouter API Client for Autonomous Support Agent (Track 2: Nemotron Stack)
 *
 * Primary Models:
 * - Chat / Reasoning / ReAct: nvidia/nemotron-3-ultra-550b-a55b:free
 * - Embeddings: nvidia/llama-nemotron-embed-vl-1b-v2:free
 *
 * Invariants & Hardened Reliability:
 * - Active key: configured via platform_settings (DB) or environment; never hardcoded
 * - Key resolution hierarchy: platform_settings (DB) -> process.env; throws when unconfigured (no hardcoded fallback)
 * - Resilient fetch: timeout enforcement (AbortSignal), jittered exponential backoff for 429 and transient 5xx errors (500, 502, 503, 504)
 * - Circuit breaker protection against cascading failures
 * - Streaming SSE reader supporting progressive generation for live chat
 * - Vector L2-normalization for cosine distance computations
 */

import { getPlatformSetting } from "@/lib/platform-settings.server";

export const DEFAULT_CHAT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
export const DEFAULT_EMBEDDING_MODEL = "nvidia/llama-nemotron-embed-vl-1b-v2:free";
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
  timeoutMs?: number;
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
 * In-memory Circuit Breaker state
 */
interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: "CLOSED" | "OPEN" | "HALF_OPEN";
}

const circuitBreaker: CircuitBreakerState = {
  failures: 0,
  lastFailureTime: 0,
  state: "CLOSED",
};

const CIRCUIT_CONFIG = {
  maxFailures: 5,
  cooldownMs: 30_000,
};

function checkCircuitBreaker(): void {
  const now = Date.now();
  if (circuitBreaker.state === "OPEN") {
    if (now - circuitBreaker.lastFailureTime > CIRCUIT_CONFIG.cooldownMs) {
      circuitBreaker.state = "HALF_OPEN";
    } else {
      throw new Error(
        `OpenRouter circuit breaker is OPEN. Upstream temporarily degraded (${Math.ceil(
          (CIRCUIT_CONFIG.cooldownMs - (now - circuitBreaker.lastFailureTime)) / 1000,
        )}s cooldown remaining).`,
      );
    }
  }
}

function recordCircuitSuccess(): void {
  if (circuitBreaker.state === "HALF_OPEN") {
    circuitBreaker.state = "CLOSED";
    circuitBreaker.failures = 0;
  }
}

function recordCircuitFailure(): void {
  circuitBreaker.failures++;
  circuitBreaker.lastFailureTime = Date.now();
  if (circuitBreaker.failures >= CIRCUIT_CONFIG.maxFailures) {
    circuitBreaker.state = "OPEN";
  }
}

/**
 * Resets the circuit breaker state (useful for tests or manual admin override).
 */
export function resetCircuitBreaker(): void {
  circuitBreaker.failures = 0;
  circuitBreaker.lastFailureTime = 0;
  circuitBreaker.state = "CLOSED";
}

/**
 * Retrieves the active OpenRouter API key from platform_settings (DB) or environment.
 * Throws when no key is configured.
 */
export async function getOpenRouterApiKey(): Promise<string> {
  const configuredKey = await getPlatformSetting("OPENROUTER_API_KEY");
  if (configuredKey && configuredKey.trim().length > 0) {
    return configuredKey.trim();
  }
  throw new Error(
    "OPENROUTER_API_KEY is not configured. Set it in platform_settings (via the /root console) or the OPENROUTER_API_KEY environment variable.",
  );
}

/**
 * Executes an HTTP fetch with timeout, jittered exponential backoff, and circuit-breaker tracking.
 */
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 3,
  initialDelayMs = 500,
  timeoutMs = 45_000,
): Promise<Response> {
  checkCircuitBreaker();

  let attempt = 0;
  let delay = initialDelayMs;

  while (true) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    // Merge external abort signal if provided
    if (options.signal) {
      options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }

    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Handle 429 Too Many Requests or 5xx Transient Server Errors with backoff
      const isTransient5xx = [500, 502, 503, 504].includes(res.status);
      if ((res.status === 429 || isTransient5xx) && attempt < maxRetries) {
        attempt++;
        const retryAfter = res.headers.get("retry-after");
        // Add random jitter (0-200ms) to prevent thundering herd
        const jitter = Math.floor(Math.random() * 200);
        const waitTime = retryAfter ? parseInt(retryAfter, 10) * 1000 + jitter : delay + jitter;
        await new Promise((resolve) => setTimeout(resolve, waitTime));
        delay *= 2;
        continue;
      }

      if (!res.ok && res.status >= 500) {
        recordCircuitFailure();
      } else if (res.ok) {
        recordCircuitSuccess();
      }

      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      const errorName = err instanceof Error ? err.name : "";
      const errorCode =
        typeof err === "object" && err !== null && "code" in err ? err.code : undefined;
      const isAbort = errorName === "AbortError";
      const isNetwork =
        errorName === "FetchError" || errorCode === "ECONNRESET" || errorCode === "ETIMEDOUT";

      if (attempt < maxRetries && isNetwork && !isAbort) {
        attempt++;
        const jitter = Math.floor(Math.random() * 200);
        await new Promise((resolve) => setTimeout(resolve, delay + jitter));
        delay *= 2;
        continue;
      }

      recordCircuitFailure();
      if (isAbort) {
        throw new Error(`OpenRouter request timed out after ${timeoutMs}ms`);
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
    3,
    500,
    options.timeoutMs ?? 45_000,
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
 * Streams chat completion tokens using Server-Sent Events (SSE).
 */
export async function* streamOpenRouterChat(
  options: ChatCompletionOptions,
): AsyncGenerator<{ content: string; done: boolean; raw?: unknown }, void, unknown> {
  const apiKey = await getOpenRouterApiKey();
  const model = options.model ?? DEFAULT_CHAT_MODEL;

  const payload: Record<string, unknown> = {
    model,
    messages: options.messages,
    temperature: options.temperature ?? 0.2,
    stream: true,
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
        "X-Title": "QUE Autonomous Support Agent (Stream)",
      },
      body: JSON.stringify(payload),
      signal: options.signal,
    },
    2,
    500,
    options.timeoutMs ?? 60_000,
  );

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `OpenRouter Streaming API failed [${response.status} ${response.statusText}]: ${errorBody}`,
    );
  }

  if (!response.body) {
    throw new Error("No response body available for streaming");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue;
        if (trimmed === "data: [DONE]") {
          yield { content: "", done: true };
          return;
        }
        if (trimmed.startsWith("data: ")) {
          try {
            const parsed = JSON.parse(trimmed.slice(6));
            const delta = parsed.choices?.[0]?.delta?.content ?? "";
            if (delta) {
              yield { content: delta, done: false, raw: parsed };
            }
          } catch {
            // Partial chunk, ignore and continue
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Normalizes a vector to unit length (L2 normalization).
 */
export function normalizeVector(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((sum, val) => sum + val * val, 0));
  if (norm === 0) return v;
  return v.map((val) => val / norm);
}

/**
 * Generates dense vector embeddings using OpenRouter (Llama Nemotron Embed VL 1B by default).
 * Vectors are L2-normalized for cosine similarity operations.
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
    3,
    500,
    30_000,
  );

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `OpenRouter Embedding API failed [${response.status} ${response.statusText}]: ${errorBody}`,
    );
  }

  const data = (await response.json()) as EmbeddingResponse;
  return data.data.sort((a, b) => a.index - b.index).map((item) => normalizeVector(item.embedding));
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
      timeoutMs: 15_000,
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
  } catch (err) {
    return {
      ok: false,
      chatLatencyMs: chatLatencyMs || Date.now() - t0,
      embeddingLatencyMs,
      chatModel: DEFAULT_CHAT_MODEL,
      embeddingModel: DEFAULT_EMBEDDING_MODEL,
      error: err instanceof Error ? err.message || String(err) : String(err),
    };
  }
}
