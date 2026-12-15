import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "./fixtures/auth";
import { PASSWORD } from "./fixtures/tenants";

test("direct Data API rejects a revoked GoTrue session", async ({ request }) => {
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_PUBLISHABLE_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("Requires the disposable loopback Supabase stack.");
  }
  const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, service, clientOptions);
  const actor = createClient(url, anon, clientOptions);
  const email = `core-session-${randomUUID()}@example.invalid`;
  const created = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (created.error) throw created.error;

  try {
    const signedIn = await actor.auth.signInWithPassword({ email, password: PASSWORD });
    if (signedIn.error) throw signedIn.error;
    const originalToken = signedIn.data.session.access_token;
    const headers = { apikey: anon, Authorization: `Bearer ${originalToken}` };
    const api = `${url}/rest/v1`;
    const ownSession = await request.post(`${api}/rpc/current_session_active`, {
      headers,
      data: {},
    });
    expect(ownSession.status()).toBe(200);
    expect(await ownSession.json()).toBe(true);
    const query = `${api}/companies?select=id&limit=1`;
    expect((await request.get(query, { headers })).status()).toBe(200);
    const revoked = await admin.auth.admin.signOut(originalToken, "global");
    expect(revoked.error).toBeNull();
    const rejected = await request.get(query, { headers });
    expect(rejected.status()).toBe(403);
    expect((await rejected.json()).code).toBe("42501");
    const rejectedRpc = await request.post(`${api}/rpc/current_session_active`, {
      headers,
      data: {},
    });
    expect(rejectedRpc.status()).toBe(403);
    const refreshed = await actor.auth.refreshSession({
      refresh_token: signedIn.data.session.refresh_token,
    });
    expect(refreshed.error).toBeTruthy();
    expect(
      (
        await request.get(query, { headers: { apikey: anon, Authorization: `Bearer ${anon}` } })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.get(query, {
          headers: { apikey: service, Authorization: `Bearer ${service}` },
        })
      ).status(),
    ).toBe(200);
  } finally {
    const removed = await admin.auth.admin.deleteUser(created.data.user.id);
    expect(removed.error).toBeNull();
  }
});

test("Staff can operate their primary and secondary appointments only", async ({
  browser,
  baseURL,
}) => {
  const url = process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !url ||
    !service ||
    !baseURL ||
    ![url, baseURL].every((endpoint) =>
      ["localhost", "127.0.0.1"].includes(new URL(endpoint).hostname),
    )
  )
    throw new Error("Requires the disposable loopback Supabase stack.");
  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const marker = randomUUID().slice(0, 8);
  const email = `core-staff-${marker}@example.invalid`;
  const owner = await admin.auth.admin.createUser({
    email: `core-owner-${marker}@example.invalid`,
    password: PASSWORD,
    email_confirm: true,
  });
  if (owner.error) throw owner.error;
  const ownerTenant = await admin
    .from("companies")
    .insert({
      owner_id: owner.data.user.id,
      slug: `core-staff-${marker}`,
      name: `Staff authorization ${marker}`,
      timezone: "Asia/Dhaka",
    })
    .select("id")
    .single();
  if (ownerTenant.error) throw ownerTenant.error;
  const actor = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (actor.error) throw actor.error;
  const user = actor.data.user;
  const company = ownerTenant.data.id;
  const membership = await admin
    .from("company_members")
    .insert({ company_id: company, user_id: user.id, role: "staff" });
  if (membership.error) throw membership.error;
  const role = await admin.from("user_roles").upsert({ user_id: user.id, role: "staff" });
  if (role.error) throw role.error;
  const grant = randomUUID();
  const delegated = await admin
    .from("custom_roles")
    .insert({ id: grant, company_id: company, name: `Cancellation ${marker}` });
  if (delegated.error) throw delegated.error;
  const enabled = await admin
    .from("custom_role_permissions")
    .insert({ custom_role_id: grant, permission_key: "bookings.cancel" });
  if (enabled.error) throw enabled.error;
  const assigned = await admin
    .from("user_custom_roles")
    .insert({ custom_role_id: grant, user_id: user.id });
  if (assigned.error) throw assigned.error;
  const professional = await admin
    .from("staff_members")
    .insert({
      company_id: company,
      user_id: user.id,
      display_name: `Assigned professional ${marker}`,
    })
    .select("id")
    .single();
  if (professional.error) throw professional.error;
  const anotherProfessional = await admin
    .from("staff_members")
    .insert({
      company_id: ownerTenant.data.id,
      display_name: `Other professional ${marker}`,
    })
    .select("id")
    .single();
  if (anotherProfessional.error) throw anotherProfessional.error;
  const [primary, secondary, unassigned] = ["Primary", "Secondary", "Unassigned"].map((label) => ({
    id: randomUUID(),
    name: `${label} contract ${marker}`,
  }));
  const inserted = await admin.from("bookings").insert(
    [
      { ...primary, staff_id: professional.data.id, assigned_staff_ids: [] },
      {
        ...secondary,
        staff_id: anotherProfessional.data.id,
        assigned_staff_ids: [professional.data.id],
      },
      { ...unassigned, staff_id: null, assigned_staff_ids: [] },
    ].map(({ id, name, ...assignment }) => ({
      id,
      customer_name: name,
      company_id: ownerTenant.data.id,
      ...assignment,
      scheduled_at: new Date(Date.now() + 86400000).toISOString(),
      status: "pending",
    })),
  );
  if (inserted.error) throw inserted.error;

  // The disposable stack owns these fixtures and retains their immutable audit history.
  const page = await browser.newPage({
    baseURL,
    timezoneId: "Pacific/Honolulu",
  });
  try {
    await signIn(page, email);
    await page.goto("/staff/bookings");
    const row = (name: string) => page.getByRole("listitem").filter({ hasText: name });
    await expect(row(primary.name)).toBeVisible();
    await expect(row(secondary.name)).toBeVisible();
    await expect(row(unassigned.name)).toHaveCount(0);
    for (const width of [1440, 1280, 390, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(row(primary.name)).toBeVisible();
      await expect(row(secondary.name)).toBeVisible();
      await expect(row(unassigned.name)).toHaveCount(0);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(0);
    }

    await row(primary.name).getByRole("button", { name: "Confirm appointment" }).click();
    await expect(row(primary.name).getByText("confirmed", { exact: true })).toBeVisible();
    const second = row(secondary.name);
    await second.getByRole("button", { name: "Cancel appointment", exact: true }).click();
    await second.getByLabel("Reason for cancellation").fill("Secondary assignee cancelled");
    await second.getByRole("button", { name: "Confirm cancellation" }).click();
    await expect(second.getByText("cancelled", { exact: true })).toBeVisible();
    const stored = await admin
      .from("bookings")
      .select("id,status,operation_version,cancel_reason")
      .in("id", [primary.id, secondary.id, unassigned.id]);
    expect(stored.error).toBeNull();
    expect(stored.data).toEqual(
      expect.arrayContaining([
        { id: primary.id, status: "confirmed", operation_version: 2, cancel_reason: null },
        {
          id: secondary.id,
          status: "cancelled",
          operation_version: 2,
          cancel_reason: "Secondary assignee cancelled",
        },
        { id: unassigned.id, status: "pending", operation_version: 1, cancel_reason: null },
      ]),
    );
    const history = await admin
      .from("booking_lifecycle_events")
      .select("booking_id,actor_id,next_version")
      .in("booking_id", [primary.id, secondary.id, unassigned.id]);
    expect(history.error).toBeNull();
    expect(history.data).toHaveLength(2);
    expect(history.data).toEqual(
      expect.arrayContaining([
        { booking_id: primary.id, actor_id: user.id, next_version: 2 },
        { booking_id: secondary.id, actor_id: user.id, next_version: 2 },
      ]),
    );
    const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!publishable) throw new Error("The local publishable key is required.");
    const apiActor = createClient(url, publishable, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const authenticated = await apiActor.auth.signInWithPassword({ email, password: PASSWORD });
    expect(authenticated.error).toBeNull();
    const saved = await admin
      .from("booking_lifecycle_events")
      .select("operation_id")
      .eq("booking_id", secondary.id)
      .single();
    if (saved.error) throw saved.error;
    const args = {
      _booking_id: secondary.id,
      _expected_version: 1,
      _operation_id: saved.data.operation_id,
      _reason: "Secondary assignee cancelled",
    };
    expect((await apiActor.rpc("cancel_booking_for_authorized_operator", args)).error).toBeNull();
    const revoked = await admin
      .from("user_custom_roles")
      .delete()
      .eq("user_id", user.id)
      .eq("custom_role_id", grant)
      .select("user_id")
      .single();
    expect(revoked.error).toBeNull();
    expect((await apiActor.rpc("current_session_active")).data).toBe(true);
    expect((await apiActor.rpc("cancel_booking_for_authorized_operator", args)).error?.code).toBe(
      "42501",
    );
    expect(
      (
        await apiActor.rpc("cancel_booking_for_authorized_operator", {
          ...args,
          _booking_id: primary.id,
          _expected_version: 2,
          _operation_id: randomUUID(),
        })
      ).error?.code,
    ).toBe("42501");
  } finally {
    await page.close();
  }
});
