/**
 * Disposable proof for auth/ingress completion (Item 4a/4b/4e).
 * Loopback-only disposable stack (phase01 harness); no production or
 * staging contact. Proves, end to end against real GoTrue/Postgres:
 *  A1 owner issues staff invitation (hash-only RPC), A2 invited staff
 *     accepts -> membership + user_roles staff row, A3 replay refused,
 *     A4 wrong-email acceptance refused, A5 expired invitation refused,
 *     A6 non-owner issuance refused, A7 active invite not replaced.
 *  B1 fresh sign-in is AAL1 and assertAal2 rejects it, B2 native TOTP
 *     enroll+challenge+verify yields AAL2 and assertAal2 accepts it.
 *  E1 auth rate-limit bucket admits 5 and refuses the 6th (the bucket
 *     customer login now calls through checkAuthRateLimit).
 * (f) changeCustomerBooking session guard is pinned by unit tests +
 * session-guard suite; the DB primitive is migration 20261204140000.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { ensureDisposableStack } from "../phase01/disposable";
import { assertAal2 } from "../../../src/lib/session-guard.server";

const results: Array<[string, boolean, string]> = [];
function check(id: string, ok: boolean, detail = "") {
  results.push([id, ok, detail]);
  console.log(`${ok ? "PASS" : "FAIL"} ${id} ${detail}`);
}
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const token = () => randomBytes(32).toString("base64url");

function totpCode(secretBase32: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secretBase32.replace(/=+$/, "").toUpperCase()) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  }
  const bytes = Buffer.alloc(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  const counter = Math.floor(Date.now() / 30000);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", bytes).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(code % 1000000).padStart(6, "0");
}
const claimsOf = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8")) as { aal?: string };

async function main() {
  const stack = await ensureDisposableStack({
    log: (m) => console.log(`[stack] ${m}`),
    needApp: false,
  });
  try {
    const { supabaseUrl, serviceRoleKey, publishableKey } = stack.env;
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    const stamp = Date.now();
    const password = "Proof-Password-123";
    const mk = async (label: string) => {
      const email = `authwire-${label}-${stamp}@example.invalid`;
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) throw new Error(`create ${label}: ${error?.message}`);
      return { id: data.user.id, email };
    };
    const owner = await mk("owner");
    const staff = await mk("staff");
    const wrong = await mk("wrong");
    const superUser = await mk("super");
    const signIn = async (email: string): Promise<SupabaseClient> => {
      const c = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw new Error(`signIn ${email}: ${error.message}`);
      return c;
    };

    const slug = `authwire-${stamp}`;
    const { data: company, error: companyError } = await admin
      .from("companies")
      .insert({ owner_id: owner.id, slug, name: "Authwire Proof Co", timezone: "UTC" })
      .select("id")
      .single();
    if (companyError) throw new Error(`company: ${companyError.message}`);

    const ownerClient = await signIn(owner.email);
    const staffClient = await signIn(staff.email);
    const wrongClient = await signIn(wrong.email);

    // A1/A7/A6 issuance
    const t1 = token();
    const issued = await ownerClient.rpc(
      "issue_team_invitation" as never,
      {
        _email: staff.email,
        _hash: hash(t1),
      } as never,
    );
    check("A1 owner issues staff invitation", !issued.error && issued.data === true);
    const t1b = token();
    const reissue = await ownerClient.rpc(
      "issue_team_invitation" as never,
      {
        _email: staff.email,
        _hash: hash(t1b),
      } as never,
    );
    check("A7 active invitation is not silently replaced", reissue.data === false);
    const nonOwner = await staffClient.rpc(
      "issue_team_invitation" as never,
      {
        _email: wrong.email,
        _hash: hash(token()),
      } as never,
    );
    check("A6 non-owner issuance refused", nonOwner.data === false);

    // A4 wrong email first (token still valid afterwards for staff)
    const wrongAccept = await wrongClient.rpc("accept_account_invitation", { _hash: hash(t1) });
    check("A4 wrong-email acceptance refused", wrongAccept.data === false);

    // A2 accept + readbacks
    const accept = await staffClient.rpc("accept_account_invitation", { _hash: hash(t1) });
    check("A2 invited staff accepts", !accept.error && accept.data === true);
    const { data: member } = await admin
      .from("company_members")
      .select("role")
      .eq("company_id", company.id)
      .eq("user_id", staff.id)
      .maybeSingle();
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", staff.id)
      .eq("role", "staff")
      .maybeSingle();
    check(
      "A2 membership + user_roles staff row persisted",
      member?.role === "staff" && roleRow?.role === "staff",
    );
    const replay = await staffClient.rpc("accept_account_invitation", { _hash: hash(t1) });
    check("A3 replay refused (single-use)", replay.data === false);

    // A5 expired
    const t2 = token();
    await ownerClient.rpc(
      "issue_team_invitation" as never,
      {
        _email: wrong.email,
        _hash: hash(t2),
      } as never,
    );
    await admin
      .from("invite_tokens")
      .update({ expires_at: new Date(Date.now() - 60000).toISOString() })
      .eq("token_hash", hash(t2));
    const expired = await wrongClient.rpc("accept_account_invitation", { _hash: hash(t2) });
    check("A5 expired invitation refused", expired.data === false);

    // B native MFA AAL1 -> AAL2
    const superClient = await signIn(superUser.email);
    const { data: s1 } = await superClient.auth.getSession();
    const aal1 = claimsOf(s1.session!.access_token).aal;
    let aal1Rejected = false;
    try {
      assertAal2({ claims: { aal: aal1 } });
    } catch {
      aal1Rejected = true;
    }
    check("B1 fresh sign-in is AAL1 and assertAal2 rejects it", aal1 === "aal1" && aal1Rejected);
    const { data: enroll, error: enrollError } = await superClient.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "authwire-proof",
    });
    if (enrollError || !enroll) throw new Error(`enroll: ${enrollError?.message}`);
    const { data: challenge, error: challengeError } = await superClient.auth.mfa.challenge({
      factorId: enroll.id,
    });
    if (challengeError || !challenge) throw new Error(`challenge: ${challengeError?.message}`);
    const { data: verified, error: verifyError } = await superClient.auth.mfa.verify({
      factorId: enroll.id,
      challengeId: challenge.id,
      code: totpCode(enroll.totp.secret),
    });
    if (verifyError || !verified) throw new Error(`verify: ${verifyError?.message}`);
    const aal2 = claimsOf(verified.access_token).aal;
    let aal2Accepted = true;
    try {
      assertAal2({ claims: { aal: aal2 } });
    } catch {
      aal2Accepted = false;
    }
    check(
      "B2 native TOTP verify yields AAL2 and assertAal2 accepts it",
      aal2 === "aal2" && aal2Accepted,
    );

    // E rate-limit bucket
    const key = `authwire-${stamp}@example.invalid|127.0.0.1`;
    let admitted = 0;
    for (let i = 0; i < 6; i++) {
      const { data } = await admin.rpc("check_rate_limit", {
        _bucket: "auth.signin",
        _key: key,
        _limit: 5,
        _window_seconds: 900,
      });
      if (data === true) admitted += 1;
    }
    check("E1 auth bucket admits 5, refuses 6th", admitted === 5, `admitted=${admitted}`);
  } finally {
    await stack.cleanup();
  }
  const failed = results.filter(([, ok]) => !ok);
  console.log(`AUTH_INGRESS_PROOF ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
