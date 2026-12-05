/**
 * LiteLLM gateway administration: model deployments + virtual keys, driven
 * with the gateway master key. Server-only; the master key comes from the
 * LITELLM_MASTER_KEY environment variable and is NEVER stored in
 * platform_settings (it controls every provider key and budget, so it
 * must not be editable from console UI).
 *
 * All functions accept an injectable fetch + env for tests. Errors never
 * include key material.
 */

export interface GatewayAdminDeps {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

export interface GatewayModel {
  id: string;
  name: string;
  providerModel: string;
  apiBase: string | null;
}

export interface VirtualKeyInfo {
  spend: number | null;
  maxBudget: number | null;
  keyAlias: string | null;
  expires: string | null;
}

function adminConfig(env: NodeJS.ProcessEnv): {
  baseUrl: string;
  masterKey: string;
} {
  const baseUrl = (env.AI_GATEWAY_URL ?? "").trim();
  if (!baseUrl) {
    throw new Error(
      "AI_GATEWAY_URL is not configured. The LiteLLM gateway must be deployed and its URL set in the deployment environment.",
    );
  }
  const masterKey = (env.LITELLM_MASTER_KEY ?? "").trim();
  if (!masterKey) {
    throw new Error(
      "LITELLM_MASTER_KEY is not configured. Set it in the deployment environment (never in platform_settings).",
    );
  }
  return { baseUrl: baseUrl.replace(/\/$/, ""), masterKey };
}

async function adminFetch(
  path: string,
  init: { method: string; body?: Record<string, unknown>; authKey?: string },
  deps?: GatewayAdminDeps,
): Promise<unknown> {
  const env = deps?.env ?? process.env;
  const { baseUrl, masterKey } = adminConfig(env);
  const fetchImpl = deps?.fetchImpl ?? fetch;
  const response = await fetchImpl(`${baseUrl}${path}`, {
    method: init.method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${init.authKey ?? masterKey}`,
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (!response.ok) {
    const bodyText = (await response.text()).slice(0, 300);
    throw new Error(
      `LiteLLM admin ${init.method} ${path} failed (${response.status}): ${bodyText || response.statusText}`,
    );
  }
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Unauthenticated liveliness probe. Returns false (never throws) when the gateway is down. */
export async function getGatewayLiveliness(deps?: GatewayAdminDeps): Promise<boolean> {
  const env = deps?.env ?? process.env;
  const baseUrl = (env.AI_GATEWAY_URL ?? "").trim();
  if (!baseUrl) return false;
  try {
    const fetchImpl = deps?.fetchImpl ?? fetch;
    const response = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/health/liveliness`, {
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Deployments known to the gateway (LiteLLM /model/info). */
/** One LiteLLM /model/info entry: only the fields the console reads. */
interface GatewayModelInfoRow {
  model_info?: { id?: string | number | null } | null;
  model_name?: string | number | null;
  litellm_params?: { model?: string | null; api_base?: string | null } | null;
}

export async function listGatewayModels(deps?: GatewayAdminDeps): Promise<GatewayModel[]> {
  const json = await adminFetch("/model/info", { method: "GET" }, deps);
  const data = (json as { data?: unknown } | null)?.data;
  const rows = (Array.isArray(data) ? data : []) as GatewayModelInfoRow[];
  return rows.map((row) => ({
    id: String(row?.model_info?.id ?? row?.model_name ?? ""),
    name: String(row?.model_name ?? ""),
    providerModel: String(row?.litellm_params?.model ?? ""),
    apiBase: row?.litellm_params?.api_base ? String(row.litellm_params.api_base) : null,
  }));
}

export async function addGatewayModel(
  input: {
    modelName: string;
    providerModel: string;
    apiKey: string;
    apiBase?: string;
    customProvider?: string;
  },
  deps?: GatewayAdminDeps,
): Promise<{ id: string }> {
  const litellmParams: Record<string, unknown> = {
    model: input.providerModel,
    api_key: input.apiKey,
  };
  if (input.apiBase) litellmParams.api_base = input.apiBase;
  if (input.customProvider) {
    litellmParams.custom_llm_provider = input.customProvider;
  }
  const json = await adminFetch(
    "/model/new",
    {
      method: "POST",
      body: { model_name: input.modelName, litellm_params: litellmParams },
    },
    deps,
  );
  const body = json as { model_info?: { id?: unknown }; id?: unknown } | null;
  return { id: String(body?.model_info?.id ?? body?.id ?? input.modelName) };
}

export async function deleteGatewayModel(modelId: string, deps?: GatewayAdminDeps): Promise<void> {
  await adminFetch("/model/delete", { method: "POST", body: { id: modelId } }, deps);
}

/** Creates a virtual key. The key value is returned ONCE — callers must store it encrypted immediately. */
export async function generateVirtualKey(
  input: { maxBudget: number; companyId?: string; keyAlias?: string },
  deps?: GatewayAdminDeps,
): Promise<{ key: string; keyAlias: string | null }> {
  const json = await adminFetch(
    "/key/generate",
    {
      method: "POST",
      body: {
        max_budget: input.maxBudget,
        ...(input.keyAlias ? { key_alias: input.keyAlias } : {}),
        metadata: input.companyId ? { company_id: input.companyId } : {},
      },
    },
    deps,
  );
  const body = json as { key?: unknown; key_alias?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  if (!key) throw new Error("LiteLLM /key/generate returned no key");
  return {
    key,
    keyAlias: typeof body?.key_alias === "string" ? body.key_alias : null,
  };
}

/**
 * Parses a /key/info payload defensively: the response shape has differed
 * between LiteLLM versions (info-nested vs flat). Unknown shapes yield
 * nulls rather than throwing, so the console degrades to "unknown spend"
 * instead of failing the whole grants list.
 */
export function parseKeyInfo(json: unknown): VirtualKeyInfo {
  const root = (json ?? {}) as Record<string, unknown>;
  const info = (root.info ?? root) as Record<string, unknown>;
  const toNumber = (value: unknown): number | null => {
    const n = typeof value === "string" ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) ? n : null;
  };
  return {
    spend: toNumber(info.spend),
    maxBudget: toNumber(info.max_budget ?? info.maxBudget),
    keyAlias:
      typeof info.key_alias === "string"
        ? info.key_alias
        : typeof info.keyAlias === "string"
          ? info.keyAlias
          : null,
    expires:
      typeof info.expires === "string"
        ? info.expires
        : info.expires instanceof Date
          ? info.expires.toISOString()
          : null,
  };
}

/**
 * Spend/budget info for one virtual key, inspected with the key itself
 * (LiteLLM /key/info self-inspection). Returns nulls on any failure —
 * spend display is best-effort and must never break the grants list.
 */
export async function getVirtualKeyInfo(
  key: string,
  deps?: GatewayAdminDeps,
): Promise<VirtualKeyInfo> {
  try {
    const json = await adminFetch("/key/info", { method: "GET", authKey: key }, deps);
    return parseKeyInfo(json);
  } catch {
    return { spend: null, maxBudget: null, keyAlias: null, expires: null };
  }
}

export async function deleteVirtualKey(key: string, deps?: GatewayAdminDeps): Promise<void> {
  await adminFetch("/key/delete", { method: "POST", body: { keys: [key] } }, deps);
}

/** Sets a virtual key's budget. Verified against the live gateway during the 4.2 proof run. */
export async function updateVirtualKeyBudget(
  key: string,
  maxBudget: number,
  deps?: GatewayAdminDeps,
): Promise<void> {
  await adminFetch("/key/update", { method: "POST", body: { key, max_budget: maxBudget } }, deps);
}
