/**
 * AI gateway client: routes QUE's chat + embedding calls through the
 * LiteLLM AI Gateway when configured, with a direct-OpenRouter fallback
 * for deployments without a gateway (production today).
 *
 * Resolution order (chat and embedding models resolve independently —
 * Anthropic has no embeddings API, so a company can chat via Claude while
 * embeddings run through OpenRouter/OpenAI):
 *   1. Per-company override in `company_ai_settings` (chat_model /
 *      embedding_model), set from the /root console or the tenant UI.
 *   2. Platform default in `platform_settings` (AI_DEFAULT_CHAT_MODEL /
 *      AI_DEFAULT_EMBEDDING_MODEL). These settings existed before but
 *      were never read; resolving them here fixes that gap in both modes.
 *   3. The built-in DEFAULT_* constants (today's OpenRouter free-tier
 *      Nemotron models).
 *
 * Key resolution in gateway mode:
 *   1. The company's own LiteLLM virtual key, stored AES-256-GCM
 *      encrypted in `company_ai_settings` (the QUE-credit path: the
 *      virtual key's budget is the company's credit).
 *   2. The platform fallback key from the AI_GATEWAY_KEY environment
 *      variable (QUE-provided AI for companies without a grant).
 * There is NO silent fallback between providers: a stored company key
 * that cannot be decrypted fails closed with a clear error instead of
 * quietly billing the platform, and a gateway failure never retries
 * against a different provider.
 *
 * In direct mode this module delegates to the OpenRouter client with the
 * resolved model passed explicitly, so behavior matches today exactly
 * except that the AI_DEFAULT_* settings are now honored.
 *
 * Embedding-model changes require re-indexing a company's knowledge base
 * (indexTenantCatalog): stored vectors were produced by the previous
 * model, and vectors from different models are not comparable.
 */

import {
  callOpenRouterChat,
  cosineSimilarity,
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBEDDING_MODEL,
  generateNemotronEmbedding,
  normalizeVector,
  type ChatCompletionOptions,
  type ChatCompletionResponse,
  type ChatMessage,
  type ToolDefinition,
} from "@/lib/ai/openrouter-client.server";
import { decryptSecret } from "@/lib/secret-encryption.server";
import { getPlatformSetting } from "@/lib/platform-settings.server";

export type {
  ChatCompletionOptions,
  ChatCompletionResponse,
  ChatMessage,
  ToolDefinition,
};
export { cosineSimilarity, normalizeVector };

export interface CompanyAiSettingsRow {
  company_id: string;
  gateway_key_encrypted: string | null;
  gateway_key_prefix: string | null;
  chat_model: string | null;
  embedding_model: string | null;
  byo_provider: string | null;
  byo_base_url: string | null;
  credit_budget: number | null;
}

/** Settings source, injectable for tests (same DI pattern as the conversation-handler cores). */
export interface AiSettingsReader {
  getCompanyAiSettings(companyId: string): Promise<CompanyAiSettingsRow | null>;
  getPlatformSetting(key: string): Promise<string | null>;
}

export interface ResolvedAiConfig {
  mode: "gateway" | "openrouter-direct";
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  embeddingModel: string;
  keySource: "company" | "platform" | "platform-setting";
}

export interface GatewayClientDeps {
  reader?: AiSettingsReader;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}

const OPENROUTER_API_BASE = "https://openrouter.ai/api/v1";

async function defaultReader(): Promise<AiSettingsReader> {
  const { supabaseAdmin } = await import(
    "@/integrations/supabase/client.server"
  );
  return {
    getCompanyAiSettings: async (companyId) => {
      // company_ai_settings is not in the generated types yet (5.4-bis
      // refresh pending); the `as any` cast follows the payments precedent.
      const { data, error } = await (supabaseAdmin as any)
        .from("company_ai_settings")
        .select(
          "company_id, gateway_key_encrypted, gateway_key_prefix, chat_model, embedding_model, byo_provider, byo_base_url, credit_budget",
        )
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      return (data as CompanyAiSettingsRow | null) ?? null;
    },
    getPlatformSetting,
  };
}

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function resolveAiConfig(
  companyId: string | null,
  deps?: GatewayClientDeps,
): Promise<ResolvedAiConfig> {
  const env = deps?.env ?? process.env;
  const reader = deps?.reader ?? (await defaultReader());
  const row = companyId ? await reader.getCompanyAiSettings(companyId) : null;

  const chatModel =
    nonEmpty(row?.chat_model) ??
    nonEmpty(await reader.getPlatformSetting("AI_DEFAULT_CHAT_MODEL")) ??
    DEFAULT_CHAT_MODEL;
  const embeddingModel =
    nonEmpty(row?.embedding_model) ??
    nonEmpty(await reader.getPlatformSetting("AI_DEFAULT_EMBEDDING_MODEL")) ??
    DEFAULT_EMBEDDING_MODEL;

  const gatewayUrl = nonEmpty(env.AI_GATEWAY_URL);
  if (gatewayUrl) {
    let apiKey: string | null = null;
    let keySource: ResolvedAiConfig["keySource"] = "platform";
    if (row?.gateway_key_encrypted) {
      let decrypted: string | null = null;
      try {
        decrypted = decryptSecret(row.gateway_key_encrypted);
      } catch {
        decrypted = null;
      }
      if (!decrypted) {
        throw new Error(
          "Company AI key is stored but cannot be decrypted. Re-grant the company key from the /root console.",
        );
      }
      apiKey = decrypted;
      keySource = "company";
    }
    if (!apiKey) {
      const platformKey = nonEmpty(env.AI_GATEWAY_KEY);
      if (!platformKey) {
        throw new Error(
          "AI gateway is configured (AI_GATEWAY_URL) but no gateway key is available: grant the company a key from the /root console or set AI_GATEWAY_KEY.",
        );
      }
      apiKey = platformKey;
    }
    return {
      mode: "gateway",
      baseUrl: gatewayUrl.replace(/\/$/, ""),
      apiKey,
      chatModel,
      embeddingModel,
      keySource,
    };
  }

  // Direct mode: the OpenRouter client resolves + validates its own key.
  const { getOpenRouterApiKey } = await import(
    "@/lib/ai/openrouter-client.server"
  );
  const apiKey = await getOpenRouterApiKey();
  return {
    mode: "openrouter-direct",
    baseUrl: OPENROUTER_API_BASE,
    apiKey,
    chatModel,
    embeddingModel,
    keySource: "platform-setting",
  };
}

interface RetryOptions {
  timeoutMs?: number;
  maxRetries?: number;
}

/**
 * Minimal POST-JSON fetch with timeout + jittered backoff on 429/5xx.
 * Non-retryable failures throw with the provider's message (truncated);
 * the API key is never included in an error.
 */
async function fetchJsonWithRetry(
  url: string,
  apiKey: string,
  payload: Record<string, unknown>,
  fetchImpl: typeof fetch,
  options?: RetryOptions,
): Promise<unknown> {
  const timeoutMs = options?.timeoutMs ?? 45_000;
  const maxRetries = options?.maxRetries ?? 3;
  let delayMs = 500;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      // Network error or timeout: retryable, never surfaces the key.
      const failure =
        err instanceof Error && err.name === "TimeoutError"
          ? new Error(`AI gateway request timed out after ${timeoutMs}ms`)
          : new Error(
              `AI gateway request failed: ${err instanceof Error ? err.message : String(err)}`,
            );
      if (attempt === maxRetries) throw failure;
      await new Promise((resolve) =>
        setTimeout(resolve, delayMs + Math.floor(Math.random() * 200)),
      );
      delayMs *= 2;
      continue;
    }
    if (response.ok) return (await response.json()) as unknown;
    const bodyText = (await response.text()).slice(0, 300);
    const retryable = response.status === 429 || response.status >= 500;
    const failure = new Error(
      `AI gateway request failed (${response.status}): ${bodyText || response.statusText}`,
    );
    if (!retryable || attempt === maxRetries) throw failure;
    await new Promise((resolve) =>
      setTimeout(resolve, delayMs + Math.floor(Math.random() * 200)),
    );
    delayMs *= 2;
  }
  throw new Error("AI gateway request failed");
}

async function chatWithConfig(
  config: ResolvedAiConfig,
  options: ChatCompletionOptions,
  fetchImpl: typeof fetch,
): Promise<ChatCompletionResponse> {
  const payload: Record<string, unknown> = {
    model: options.model ?? config.chatModel,
    messages: options.messages,
    temperature: options.temperature ?? 0.2,
  };
  if (options.max_tokens) payload.max_tokens = options.max_tokens;
  if (options.top_p) payload.top_p = options.top_p;
  if (options.tools && options.tools.length > 0) {
    payload.tools = options.tools;
    if (options.tool_choice) payload.tool_choice = options.tool_choice;
  }
  const json = (await fetchJsonWithRetry(
    `${config.baseUrl}/chat/completions`,
    config.apiKey,
    payload,
    fetchImpl,
    { timeoutMs: options.timeoutMs },
  )) as { choices?: unknown };
  if (!json || !Array.isArray(json.choices)) {
    throw new Error("AI gateway returned an unexpected chat response shape");
  }
  return json as ChatCompletionResponse;
}

async function embedWithConfig(
  config: ResolvedAiConfig,
  texts: string | string[],
  fetchImpl: typeof fetch,
): Promise<number[][]> {
  const input = Array.isArray(texts) ? texts : [texts];
  if (input.length === 0) return [];
  const json = (await fetchJsonWithRetry(
    `${config.baseUrl}/embeddings`,
    config.apiKey,
    { model: config.embeddingModel, input },
    fetchImpl,
  )) as { data?: Array<{ embedding?: unknown }> };
  if (!json || !Array.isArray(json.data)) {
    throw new Error("AI gateway returned an unexpected embedding response shape");
  }
  return json.data.map((d) =>
    normalizeVector(Array.isArray(d.embedding) ? d.embedding : []),
  );
}

export async function callGatewayChat(
  companyId: string,
  options: ChatCompletionOptions,
  deps?: GatewayClientDeps,
): Promise<ChatCompletionResponse> {
  const config = await resolveAiConfig(companyId, deps);
  if (config.mode === "openrouter-direct") {
    return callOpenRouterChat({
      ...options,
      model: options.model ?? config.chatModel,
    });
  }
  return chatWithConfig(config, options, deps?.fetchImpl ?? fetch);
}

export async function generateGatewayEmbedding(
  companyId: string,
  texts: string | string[],
  deps?: GatewayClientDeps,
): Promise<number[][]> {
  const config = await resolveAiConfig(companyId, deps);
  if (config.mode === "openrouter-direct") {
    return generateNemotronEmbedding(texts, config.embeddingModel);
  }
  return embedWithConfig(config, texts, deps?.fetchImpl ?? fetch);
}

export interface AiConnectionTest {
  ok: boolean;
  provider: "gateway" | "openrouter-direct";
  gatewayConfigured: boolean;
  chatLatencyMs: number;
  embeddingLatencyMs: number;
  chatModel: string;
  embeddingModel: string;
  sampleResponse?: string;
  error?: string;
}

/**
 * Console probe: exercises the active path (gateway when configured, else
 * direct OpenRouter) with a chat ping + an embedding call, using platform
 * defaults (no company). Same field shape as testOpenRouterConnection,
 * plus the provider + gatewayConfigured fields the console renders.
 */
export async function testAiConnection(
  deps?: GatewayClientDeps,
): Promise<AiConnectionTest> {
  const env = deps?.env ?? process.env;
  const gatewayConfigured = Boolean(nonEmpty(env.AI_GATEWAY_URL));
  const t0 = Date.now();
  let chatLatencyMs = 0;
  let embeddingLatencyMs = 0;
  let chatModel = DEFAULT_CHAT_MODEL;
  let embeddingModel = DEFAULT_EMBEDDING_MODEL;
  try {
    const config = await resolveAiConfig(null, deps);
    chatModel = config.chatModel;
    embeddingModel = config.embeddingModel;
    const fetchImpl = deps?.fetchImpl ?? fetch;

    const chatStart = Date.now();
    let sample: string;
    if (config.mode === "openrouter-direct") {
      const res = await callOpenRouterChat({
        messages: [{ role: "user", content: "Ping. Respond strictly with 'PONG'." }],
        temperature: 0,
        max_tokens: 10,
        timeoutMs: 15_000,
        model: config.chatModel,
      });
      sample = res.choices[0]?.message?.content?.trim() ?? "OK";
    } else {
      const res = await chatWithConfig(
        config,
        {
          messages: [{ role: "user", content: "Ping. Respond strictly with 'PONG'." }],
          temperature: 0,
          max_tokens: 10,
          timeoutMs: 15_000,
        },
        fetchImpl,
      );
      sample = res.choices[0]?.message?.content?.trim() ?? "OK";
    }
    chatLatencyMs = Date.now() - chatStart;

    const embedStart = Date.now();
    if (config.mode === "openrouter-direct") {
      await generateNemotronEmbedding(
        "Health check probe vectorization",
        config.embeddingModel,
      );
    } else {
      await embedWithConfig(config, "Health check probe vectorization", fetchImpl);
    }
    embeddingLatencyMs = Date.now() - embedStart;

    return {
      ok: true,
      provider: config.mode,
      gatewayConfigured,
      chatLatencyMs,
      embeddingLatencyMs,
      chatModel,
      embeddingModel,
      sampleResponse: sample,
    };
  } catch (err: any) {
    return {
      ok: false,
      provider: gatewayConfigured ? "gateway" : "openrouter-direct",
      gatewayConfigured,
      chatLatencyMs: chatLatencyMs || Date.now() - t0,
      embeddingLatencyMs,
      chatModel,
      embeddingModel,
      error: err?.message || String(err),
    };
  }
}
