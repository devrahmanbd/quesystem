import { createFileRoute } from "@tanstack/react-router";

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

function toScimUser(u: any) {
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", "SCIM_BEARER_TOKEN")
    .maybeSingle();
  const expected = data?.value;
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function getDefaultRole(): Promise<"owner" | "staff" | "customer"> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", "SCIM_DEFAULT_ROLE")
    .maybeSingle();
  const v = (data?.value ?? "staff").toLowerCase();
  if (v === "owner" || v === "customer") return v;
  return "staff";
}

async function handle(request: Request, splat: string) {
  if (!(await authorize(request))) return scimError(401, "Unauthorized");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const segments = splat.split("/").filter(Boolean);
  const resource = segments[0];
  const id = segments[1];
  const url = new URL(request.url);

  if (resource !== "Users") return scimError(404, "Resource not supported");

  if (request.method === "GET" && !id) {
    const filter = url.searchParams.get("filter") ?? "";
    const m = filter.match(/userName\s+eq\s+"([^"]+)"/i);
    if (m) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const found = (list?.users ?? []).find((u: any) => u.email?.toLowerCase() === m[1].toLowerCase());
      return Response.json({
        schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
        totalResults: found ? 1 : 0,
        Resources: found ? [toScimUser(found)] : [],
        startIndex: 1,
        itemsPerPage: found ? 1 : 0,
      });
    }
    const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 100 });
    const users = (list?.users ?? []).map(toScimUser);
    return Response.json({
      schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
      totalResults: users.length,
      Resources: users,
      startIndex: 1,
      itemsPerPage: users.length,
    });
  }

  if (request.method === "GET" && id) {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(id);
    if (error || !data?.user) return scimError(404, "User not found");
    return Response.json(toScimUser(data.user));
  }

  if (request.method === "POST" && !id) {
    const body = await request.json().catch(() => ({}));
    const email = body.userName ?? body.emails?.[0]?.value;
    if (!email) return scimError(400, "userName required");
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        first_name: body.name?.givenName ?? "",
        last_name: body.name?.familyName ?? "",
        provisioned_by: "scim",
      },
    });
    if (error || !data.user) return scimError(409, error?.message ?? "Create failed");
    const newUserId = data.user.id;
    const role = await getDefaultRole();
    if (role !== "customer") {
      await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: newUserId, role: role as "owner" | "staff" })
        .then(() => null, () => null);
    }
    // Tenant binding + custom-role assignment so SCIM users don't land role-less.
    const { data: cfg } = await supabaseAdmin
      .from("platform_settings")
      .select("key, value")
      .in("key", ["SCIM_DEFAULT_COMPANY_ID", "SCIM_DEFAULT_CUSTOM_ROLE_ID"]);
    const map = Object.fromEntries((cfg ?? []).map((r: any) => [r.key, r.value]));
    const companyId = map.SCIM_DEFAULT_COMPANY_ID || null;
    const customRoleId = map.SCIM_DEFAULT_CUSTOM_ROLE_ID || null;
    if (companyId) {
      await supabaseAdmin
        .from("company_members")
        .insert({ company_id: companyId, user_id: newUserId, role: role === "owner" ? "owner" : "staff" })
        .then(() => null, () => null);
    }
    if (customRoleId) {
      await supabaseAdmin
        .from("user_custom_roles")
        .insert({ user_id: newUserId, custom_role_id: customRoleId })
        .then(() => null, () => null);
    }
    await supabaseAdmin.from("audit_log").insert({
      actor_id: null,
      action: "scim.user.provisioned",
      target_type: "auth.user",
      target_id: newUserId,
      metadata: { email, role, company_id: companyId, custom_role_id: customRoleId },
    }).then(() => null, () => null);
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
      await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
    } else if (active === true) {
      await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: "none" });
    }
    const { data } = await supabaseAdmin.auth.admin.getUserById(id);
    return Response.json(data?.user ? toScimUser(data.user) : { id });
  }

  if (request.method === "DELETE" && id) {
    await supabaseAdmin.auth.admin.deleteUser(id);
    return new Response(null, { status: 204 });
  }

  return scimError(405, "Method not allowed");
}

export const Route = createFileRoute("/api/public/scim/v2/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => handle(request, params._splat ?? ""),
      POST: async ({ request, params }) => handle(request, params._splat ?? ""),
      PATCH: async ({ request, params }) => handle(request, params._splat ?? ""),
      PUT: async ({ request, params }) => handle(request, params._splat ?? ""),
      DELETE: async ({ request, params }) => handle(request, params._splat ?? ""),
    },
  },
});
