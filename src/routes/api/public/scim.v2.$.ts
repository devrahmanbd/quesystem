import { createFileRoute } from "@tanstack/react-router";
import type { AuthUser } from "@supabase/supabase-js";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

// Minimal SCIM 2.0 Users endpoint. IdPs (Okta, Azure AD, OneLogin) call:
//   GET    /api/public/scim/v2/Users?filter=userName eq "x@y.com"
//   POST   /api/public/scim/v2/Users
//   GET    /api/public/scim/v2/Users/:id
//   PATCH  /api/public/scim/v2/Users/:id
//   DELETE /api/public/scim/v2/Users/:id
// Bearer auth: token stored in platform_settings.SCIM_BEARER_TOKEN.

function scimError(status: number, detail: string) {
  return new Response(
    JSON.stringify({
      schemas: ["urn:ietf:params:scim:api:messages:2.0:Error"],
      status: String(status),
      detail,
    }),
    { status, headers: { "Content-Type": "application/scim+json" } },
  );
}

function toScimUser(u: AuthUser) {
  const email = u.email ?? u.user_metadata?.email ?? "";
  return {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
    id: u.id,
    userName: email,
    active: !u.banned_until,
    emails: email ? [{ value: email, primary: true }] : [],
    name: {
      givenName: u.user_metadata?.first_name ?? "",
      familyName: u.user_metadata?.last_name ?? "",
    },
    meta: { resourceType: "User", created: u.created_at, lastModified: u.updated_at },
  };
}

async function authorize(request: Request) {
  const { getScimSetting } = await import("@/lib/scim-admin.server");
  const expected = await getScimSetting("SCIM_BEARER_TOKEN");
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function scimTooManyRequests(retryAfterSec?: number) {
  const res = scimError(429, "Too Many Requests");
  res.headers.set("Retry-After", String(Math.max(1, Math.ceil(retryAfterSec ?? 60))));
  return res;
}

async function handle(request: Request, splat: string) {
  // Hardening round (2026-11-27): SCIM is a provisioning surface and
  // previously had NO rate limit. Layered and fail-closed:
  //   1. per client IP, pre-auth — token-guessing attempts count too:
  //      300 / min (IdP syncs are chatty but bounded);
  //   2. per bearer token, post-auth, keyed by the token's one-way
  //      hash (the raw token is never a limiter key or log value):
  //      600 / min.
  const { rateLimit, clientIp, hashRateLimitKey } = await import("@/lib/rate-limit.server");
  const ip = await clientIp(request);
  const ipRl = await rateLimit({
    bucket: "scim",
    key: ip,
    limit: 300,
    windowSec: 60,
    tier: "API",
    tenantId: "system",
    failureMode: "closed",
  });
  if (!ipRl.ok) return scimTooManyRequests(ipRl.retryAfterSec);
  if (!(await authorize(request))) return scimError(401, "Unauthorized");
  const bearer = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const tokenRl = await rateLimit({
    bucket: "scim.token",
    key: hashRateLimitKey(bearer),
    limit: 600,
    windowSec: 60,
    tier: "API",
    tenantId: "system",
    failureMode: "closed",
  });
  if (!tokenRl.ok) return scimTooManyRequests(tokenRl.retryAfterSec);
  const scimAdmin = await import("@/lib/scim-admin.server");
  const segments = splat.split("/").filter(Boolean);
  const resource = segments[0];
  const id = segments[1];
  const url = new URL(request.url);

  if (resource !== "Users") return scimError(404, "Resource not supported");

  if (request.method === "GET" && !id) {
    const scope = await scimAdmin.getScimCompanyScope();
    let scopedIds: Set<string> | null = null;
    if (scope) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: members } = await supabaseAdmin
        .from("company_members")
        .select("user_id")
        .eq("company_id", scope);
      scopedIds = new Set((members ?? []).map((m) => m.user_id));
    }
    const filter = url.searchParams.get("filter") ?? "";
    const m = filter.match(/userName\s+eq\s+"([^"]+)"/i);
    if (m) {
      const { data: list } = await scimAdmin.listScimAuthUsers(1, 200);
      const found = (list?.users ?? []).find(
        (u) => u.email?.toLowerCase() === m[1].toLowerCase() && (!scopedIds || scopedIds.has(u.id)),
      );
      return Response.json({
        schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
        totalResults: found ? 1 : 0,
        Resources: found ? [toScimUser(found)] : [],
        startIndex: 1,
        itemsPerPage: found ? 1 : 0,
      });
    }
    const { data: list } = await scimAdmin.listScimAuthUsers(1, 100);
    const users = (list?.users ?? [])
      .filter((u) => !scopedIds || scopedIds.has(u.id))
      .map(toScimUser);
    return Response.json({
      schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
      totalResults: users.length,
      Resources: users,
      startIndex: 1,
      itemsPerPage: users.length,
    });
  }

  if (request.method === "GET" && id) {
    const { data, error } = await scimAdmin.getScimAuthUser(id);
    if (error || !data?.user) return scimError(404, "User not found");
    return Response.json(toScimUser(data.user));
  }

  if (request.method === "POST" && !id) {
    const body = await request.json().catch(() => ({}));
    const email = body.userName ?? body.emails?.[0]?.value;
    if (!email) return scimError(400, "userName required");
    const { data, error } = await scimAdmin.createScimAuthUser(body);
    if (error || !data?.user) return scimError(409, error?.message ?? "Create failed");
    return new Response(JSON.stringify(toScimUser(data.user)), {
      status: 201,
      headers: { "Content-Type": "application/scim+json" },
    });
  }

  if ((request.method === "PATCH" || request.method === "PUT") && id) {
    const body = await request.json().catch(() => ({}));
    const ops = body.Operations ?? [];
    let active: boolean | undefined;
    for (const op of ops) {
      if ((op.path === "active" || !op.path) && typeof op.value === "boolean") active = op.value;
      if (op.value?.active !== undefined) active = op.value.active;
    }
    if (active === false) {
      await scimAdmin.setScimAuthUserActive(id, false);
    } else if (active === true) {
      await scimAdmin.setScimAuthUserActive(id, true);
    }
    const { data } = await scimAdmin.getScimAuthUser(id);
    return Response.json(data?.user ? toScimUser(data.user) : { id });
  }

  if (request.method === "DELETE" && id) {
    const res = await scimAdmin.deleteScimAuthUser(id);
    if (res?.error) return scimError(403, res.error.message ?? "Forbidden");
    return new Response(null, { status: 204 });
  }

  return scimError(405, "Method not allowed");
}

export const Route = createFileRoute("/api/public/scim/v2/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => handle(request, params._splat ?? ""),
      POST: async ({ request, params }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        return origin.ok ? handle(request, params._splat ?? "") : forbidden(origin.reason);
      },
      PATCH: async ({ request, params }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        return origin.ok ? handle(request, params._splat ?? "") : forbidden(origin.reason);
      },
      PUT: async ({ request, params }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        return origin.ok ? handle(request, params._splat ?? "") : forbidden(origin.reason);
      },
      DELETE: async ({ request, params }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        return origin.ok ? handle(request, params._splat ?? "") : forbidden(origin.reason);
      },
    },
  },
});
