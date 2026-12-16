import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const {
  SUPABASE_URL: url,
  SUPABASE_PUBLISHABLE_KEY: key,
  SUPABASE_SERVICE_ROLE_KEY: service,
} = process.env;
assert(
  url && ["localhost", "127.0.0.1"].includes(new URL(url).hostname) && key && service,
  "A disposable loopback Supabase stack is required.",
);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, options);
const password = `Synthetic-${randomUUID()}`;
const users = [];
const companyId = randomUUID();
let platformClient;
let enrolledFactor;
let platformId;
const checked = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of secret.replace(/=+$/, "")) {
    bits += alphabet.indexOf(character.toUpperCase()).toString(2).padStart(5, "0");
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const bytes = bits.match(/.{8}/g).map((byte) => Number.parseInt(byte, 2));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  return String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function makeActor(email) {
  const { user } = checked(
    await admin.auth.admin.createUser({ email, password, email_confirm: true }),
  );
  users.push(user.id);
  const client = createClient(url, key, options);
  const { session } = checked(await client.auth.signInWithPassword({ email, password }));
  return { id: user.id, client, token: session.access_token };
}

async function rest(path, token, body) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

try {
  assert(process.env.QUE_TEST_ADMIN_PASSWORD, "Set the disposable seeded admin password.");
  platformClient = createClient(url, key, options);
  const platformSession = checked(
    await platformClient.auth.signInWithPassword({
      email: "admin@test.local",
      password: process.env.QUE_TEST_ADMIN_PASSWORD,
    }),
  );
  platformId = platformSession.user.id;
  const platform = {
    client: platformClient,
    id: platformSession.user.id,
    token: platformSession.session.access_token,
  };
  const owner = await makeActor(`owner-${randomUUID()}@example.invalid`);
  const outsider = await makeActor(`outsider-${randomUUID()}@example.invalid`);

  checked(
    await admin.from("companies").insert({
      id: companyId,
      owner_id: owner.id,
      name: "Assurance fixture",
      slug: `aal-${companyId.slice(0, 8)}`,
      is_published: false,
    }),
  );

  const tenant = `companies?select=id&id=eq.${companyId}`;
  const denied = await rest(tenant, platform.token);
  assert.equal(denied.status, 403);
  assert.equal(denied.data.message, "super-admin Data API access requires AAL2");
  for (const [path, body] of [
    ["rpc/get_db_hotspots", { _limit: 1 }],
    ["rpc/reset_db_hotspots", {}],
  ]) {
    const result = await rest(path, platform.token, body);
    assert.equal(result.status, 403);
    assert.equal(result.data.code, "42501");
  }
  const readOnlyRpc = await rest("rpc/get_db_hotspots?_limit=1", platform.token);
  assert.equal(readOnlyRpc.status, 403);
  assert.equal(readOnlyRpc.data.message, "super-admin Data API access requires AAL2");
  const graphql = await fetch(`${url}/graphql/v1`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${platform.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: "{ __typename }" }),
  });
  assert.equal(graphql.status, 403);
  assert.equal((await graphql.json()).message, "super-admin Data API access requires AAL2");
  assert.deepEqual(await rest("rpc/current_session_active", platform.token, {}), {
    status: 200,
    data: true,
  });
  assert.deepEqual(
    await rest("rpc/has_role", platform.token, { _user_id: platform.id, _role: "super_admin" }),
    { status: 200, data: true },
  );
  assert.deepEqual(await rest(tenant, owner.token), { status: 200, data: [{ id: companyId }] });
  assert.deepEqual(await rest(tenant, outsider.token), { status: 200, data: [] });
  assert.equal((await rest("rpc/reset_db_hotspots", outsider.token, {})).status, 403);

  assert.equal(
    (
      await rest("user_roles", outsider.token, {
        user_id: outsider.id,
        role: "super_admin",
      })
    ).status,
    403,
  );
  const promoted = checked(
    await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", outsider.id)
      .eq("role", "super_admin")
      .maybeSingle(),
  );
  assert.equal(promoted, null);
  const factor = checked(await platform.client.auth.mfa.enroll({ factorType: "totp" }));
  enrolledFactor = factor.id;
  const challenge = checked(await platform.client.auth.mfa.challenge({ factorId: factor.id }));
  const session = checked(
    await platform.client.auth.mfa.verify({
      factorId: factor.id,
      challengeId: challenge.id,
      code: totp(factor.totp.secret),
    }),
  );
  assert.equal(
    JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url")).aal,
    "aal2",
  );
  assert.deepEqual(await rest(tenant, session.access_token), {
    status: 200,
    data: [{ id: companyId }],
  });
  assert.equal((await rest("rpc/reset_db_hotspots", platform.token, {})).status, 403);
  assert.equal((await rest(tenant, service)).status, 200);
  const diagnostics = await rest("rpc/get_db_hotspots", session.access_token, { _limit: 1 });
  assert.equal(diagnostics.status, 200, JSON.stringify(diagnostics.data));
  assert.ok(Array.isArray(diagnostics.data));
  const revoked = await admin.auth.admin.signOut(session.access_token, "global");
  assert.equal(revoked.error, null);
  const afterRevocation = await rest(tenant, session.access_token);
  assert.equal(afterRevocation.status, 403);
  assert.equal(afterRevocation.data.message, "session is no longer active");
  const safeFeed = "external_calendar_feeds?select=id&limit=1";
  assert.equal((await rest(safeFeed, owner.token)).status, 200);
  for (const column of [
    "url",
    "caldav_home",
    "username",
    "password",
    "connection_ciphertext",
    "last_sync_error",
  ]) {
    const response = await rest(`external_calendar_feeds?select=${column}&limit=1`, owner.token);
    assert.equal(response.status, 403, `Direct reads of ${column} must be denied`);
    assert.equal(response.data.code, "42501");
  }
  const publicStaff = randomUUID();
  const publicService = randomUUID();
  checked(
    await admin
      .from("staff_members")
      .insert({ id: publicStaff, company_id: companyId, display_name: "Public staff" }),
  );
  checked(
    await admin.from("services").insert({
      id: publicService,
      company_id: companyId,
      name: "Public service",
      min_notice_minutes: 0,
    }),
  );
  checked(
    await admin.from("staff_availability").insert(
      Array.from({ length: 7 }, (_, weekday) => ({
        staff_id: publicStaff,
        weekday,
        start_time: "09:00",
        end_time: "17:00",
      })),
    ),
  );
  checked(await admin.from("companies").update({ is_published: true }).eq("id", companyId));
  assert.deepEqual(await rest(tenant, key), { status: 200, data: [{ id: companyId }] });
  const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const offered = await rest("rpc/availability_slots_authoritative", key, {
    _company_id: companyId,
    _service_id: publicService,
    _staff_id: publicStaff,
    _local_date: date,
  });
  assert.equal(offered.status, 200);
  assert.ok(offered.data.length > 0, "Anonymous discovery offered no times");
  console.log(
    "PostgREST assurance, tenant isolation, RPC denial, native step-up and service access passed.",
  );
} finally {
  if (enrolledFactor)
    checked(
      await admin.auth.admin.mfa.deleteFactor({
        id: enrolledFactor,
        userId: platformId,
      }),
    );
  checked(await admin.from("services").delete().eq("company_id", companyId));
  for (const { id } of checked(
    await admin.from("staff_members").select("id").eq("company_id", companyId),
  )) {
    checked(await admin.from("staff_availability").delete().eq("staff_id", id));
  }
  checked(await admin.from("staff_members").delete().eq("company_id", companyId));
  checked(await admin.from("companies").delete().eq("id", companyId));
  for (const id of users) {
    checked(await admin.from("user_roles").delete().eq("user_id", id));
    checked(await admin.auth.admin.deleteUser(id));
  }
}
