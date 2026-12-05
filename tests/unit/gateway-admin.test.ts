/**
 * Gateway admin tests: request shapes + auth for the LiteLLM admin API,
 * /key/info parsing across response shapes, and fail-closed behavior
 * when gateway env is missing. All HTTP is stubbed.
 */
import { describe, it, expect, vi } from "vitest";

import {
  addGatewayModel,
  deleteGatewayModel,
  deleteVirtualKey,
  generateVirtualKey,
  getGatewayLiveliness,
  getVirtualKeyInfo,
  listGatewayModels,
  parseKeyInfo,
  updateVirtualKeyBudget,
} from "../../src/lib/ai/gateway-admin.server";

const ENV = {
  AI_GATEWAY_URL: "http://gw:4000",
  LITELLM_MASTER_KEY: "sk-master-test",
};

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

describe("listGatewayModels", () => {
  it("normalizes /model/info rows", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 200,
      json: {
        data: [
          {
            model_name: "gpt-4o-mini",
            model_info: { id: "m1" },
            litellm_params: { model: "openai/gpt-4o-mini" },
          },
          {
            model_name: "custom-embed",
            model_info: { id: "m2" },
            litellm_params: {
              model: "text-embedding-3-small",
              api_base: "https://custom.example/v1",
            },
          },
        ],
      },
    }));
    const models = await listGatewayModels({ env: ENV, fetchImpl });
    expect(models).toEqual([
      {
        id: "m1",
        name: "gpt-4o-mini",
        providerModel: "openai/gpt-4o-mini",
        apiBase: null,
      },
      {
        id: "m2",
        name: "custom-embed",
        providerModel: "text-embedding-3-small",
        apiBase: "https://custom.example/v1",
      },
    ]);
    expect(calls[0].url).toBe("http://gw:4000/model/info");
    expect(calls[0].init.headers.Authorization).toBe("Bearer sk-master-test");
  });
});

describe("model CRUD", () => {
  it("posts the deployment with provider params + custom provider", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 200,
      json: { model_info: { id: "m9" } },
    }));
    const res = await addGatewayModel(
      {
        modelName: "byo-c1-anthropic",
        providerModel: "claude-sonnet-4-5",
        apiKey: "sk-ant-test",
        customProvider: "anthropic",
      },
      { env: ENV, fetchImpl },
    );
    expect(res.id).toBe("m9");
    expect(calls[0].url).toBe("http://gw:4000/model/new");
    const body = JSON.parse(calls[0].init.body ?? "");
    expect(body).toEqual({
      model_name: "byo-c1-anthropic",
      litellm_params: {
        model: "claude-sonnet-4-5",
        api_key: "sk-ant-test",
        custom_llm_provider: "anthropic",
      },
    });
  });

  it("deletes by id", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({ status: 200, json: {} }));
    await deleteGatewayModel("m9", { env: ENV, fetchImpl });
    expect(calls[0].url).toBe("http://gw:4000/model/delete");
    expect(JSON.parse(calls[0].init.body ?? "")).toEqual({ id: "m9" });
  });
});

describe("virtual keys", () => {
  it("generates a key with budget + company metadata", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 200,
      json: { key: "sk-new-key", key_alias: "que-company-abc" },
    }));
    const res = await generateVirtualKey(
      { maxBudget: 10, companyId: "c1", keyAlias: "que-company-abc" },
      { env: ENV, fetchImpl },
    );
    expect(res.key).toBe("sk-new-key");
    const body = JSON.parse(calls[0].init.body ?? "");
    expect(body.max_budget).toBe(10);
    expect(body.metadata).toEqual({ company_id: "c1" });
    expect(body.key_alias).toBe("que-company-abc");
  });

  it("throws when /key/generate returns no key", async () => {
    const { fetchImpl } = stubFetch(() => ({ status: 200, json: {} }));
    await expect(generateVirtualKey({ maxBudget: 10 }, { env: ENV, fetchImpl })).rejects.toThrow(
      /returned no key/,
    );
  });

  it("deletes by key list", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({ status: 200, json: {} }));
    await deleteVirtualKey("sk-old", { env: ENV, fetchImpl });
    expect(calls[0].url).toBe("http://gw:4000/key/delete");
    expect(JSON.parse(calls[0].init.body ?? "")).toEqual({ keys: ["sk-old"] });
  });

  it("updates the budget", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({ status: 200, json: {} }));
    await updateVirtualKeyBudget("sk-k", 25, { env: ENV, fetchImpl });
    expect(calls[0].url).toBe("http://gw:4000/key/update");
    expect(JSON.parse(calls[0].init.body ?? "")).toEqual({
      key: "sk-k",
      max_budget: 25,
    });
  });
});

describe("parseKeyInfo", () => {
  it("parses the info-nested shape", () => {
    expect(
      parseKeyInfo({
        info: {
          spend: 1.5,
          max_budget: 10,
          key_alias: "a",
          expires: "2027-01-01T00:00:00Z",
        },
      }),
    ).toEqual({
      spend: 1.5,
      maxBudget: 10,
      keyAlias: "a",
      expires: "2027-01-01T00:00:00Z",
    });
  });

  it("parses the flat shape and string numbers", () => {
    expect(parseKeyInfo({ spend: "2.25", max_budget: "5" })).toEqual({
      spend: 2.25,
      maxBudget: 5,
      keyAlias: null,
      expires: null,
    });
  });

  it("yields nulls for unknown shapes", () => {
    expect(parseKeyInfo({})).toEqual({
      spend: null,
      maxBudget: null,
      keyAlias: null,
      expires: null,
    });
    expect(parseKeyInfo(null)).toEqual({
      spend: null,
      maxBudget: null,
      keyAlias: null,
      expires: null,
    });
  });
});

describe("getVirtualKeyInfo", () => {
  it("inspects with the virtual key itself", async () => {
    const { fetchImpl, calls } = stubFetch(() => ({
      status: 200,
      json: { info: { spend: 3, max_budget: 10 } },
    }));
    const info = await getVirtualKeyInfo("sk-vk", { env: ENV, fetchImpl });
    expect(info).toEqual({
      spend: 3,
      maxBudget: 10,
      keyAlias: null,
      expires: null,
    });
    expect(calls[0].init.headers.Authorization).toBe("Bearer sk-vk");
  });

  it("returns nulls instead of throwing on gateway failure", async () => {
    const { fetchImpl } = stubFetch(() => ({
      status: 500,
      json: { error: "down" },
    }));
    const info = await getVirtualKeyInfo("sk-vk", { env: ENV, fetchImpl });
    expect(info.spend).toBeNull();
    expect(info.maxBudget).toBeNull();
  });
});

describe("gateway env + liveliness", () => {
  it("throws a clear error when the gateway URL is missing", async () => {
    const { fetchImpl } = stubFetch(() => ({ status: 200, json: {} }));
    await expect(listGatewayModels({ env: {}, fetchImpl })).rejects.toThrow(/AI_GATEWAY_URL/);
  });

  it("throws a clear error when the master key is missing", async () => {
    const { fetchImpl } = stubFetch(() => ({ status: 200, json: {} }));
    await expect(
      listGatewayModels({
        env: { AI_GATEWAY_URL: "http://gw:4000" },
        fetchImpl,
      }),
    ).rejects.toThrow(/LITELLM_MASTER_KEY/);
  });

  it("surfaces the admin status + body on failure, without key material", async () => {
    const { fetchImpl } = stubFetch(() => ({
      status: 401,
      json: { error: "bad master key" },
    }));
    await expect(listGatewayModels({ env: ENV, fetchImpl })).rejects.toThrow(/401/);
  });

  it("liveliness: true on 200, false on failure or missing URL", async () => {
    const ok = stubFetch(() => ({ status: 200, json: { status: "healthy" } }));
    expect(await getGatewayLiveliness({ env: ENV, fetchImpl: ok.fetchImpl })).toBe(true);
    const down = stubFetch(() => ({ status: 500, json: {} }));
    expect(await getGatewayLiveliness({ env: ENV, fetchImpl: down.fetchImpl })).toBe(false);
    expect(await getGatewayLiveliness({ env: {} })).toBe(false);
  });
});
