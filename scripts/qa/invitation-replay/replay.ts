/**
 * Retained harness: invitation token replay denial (atomic single-use).
 *
 * Phase 01 acceptance proved invitation acceptance but had no retained,
 * runnable harness for replay denial, so that property was recorded as
 * not run. This harness closes the gap end to end against real
 * GoTrue/Postgres on the loopback-only disposable stack (phase01
 * harness, needApp=false; no production or staging contact):
 *
 *   R1  owner issues a staff invitation (hash-only RPC); the stored row
 *       is single-use, unconsumed, unrevoked, ~72h expiry, hash only.
 *   R2  wrong-token acceptance is denied; invitation stays unconsumed.
 *   R3  wrong-email acceptance is denied; invitation stays unconsumed
 *       and the wrong user gains no membership.
 *   R4  the invited staff member accepts exactly once.
 *   R5  independent DB readbacks: exactly one company_members row,
 *       exactly one user_roles staff row, invite consumed with
 *       consumed_at set, exactly one staff.invitation_accepted audit
 *       row (and one staff.invitation_issued row) for the invite.
 *   R6  replay of the same token by the same user is denied.
 *   R7  replay of the same token by a different user is denied.
 *   R8  replays leave no duplicate side effects: membership, role and
 *       audit counts and consumed_at are unchanged.
 *   R9  an expired invitation is denied with no side effects.
 *   R10 a revoked invitation is denied with no side effects.
 *   R11 two concurrent accepts of one fresh invitation: exactly one
 *       succeeds, the other is denied, side effects stay singular.
 *
 * Run: bun run test:qa:invitation-replay
 * Raw tokens and the disposable password exist only in this process;
 * output is sanitized counts/verdicts only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import { ensureDisposableStack } from "../phase01/disposable";

const results: Array<[string, boolean, string]> = [];
function check(id: string, ok: boolean, detail = "") {
  results.push([id, ok, detail]);
  console.log(`${ok ? "PASS" : "FAIL"} ${id}${detail ? ` ${detail}` : ""}`);
}
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const token = () => randomBytes(32).toString("base64url");

async function main() {
  const stack = await ensureDisposableStack({
    log: (m) => console.log(`[stack] ${m}`),
    needApp: false,
  });
  try {
    const { supabaseUrl, serviceRoleKey, publishableKey } = stack.env;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });
    const stamp = Date.now();
    const password = `Replay-${randomBytes(12).toString("base64url")}-1`;
    const mk = async (label: string) => {
      const email = `invreplay-${label}-${stamp}@example.invalid`;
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
    const expiredUser = await mk("expired");
    const revokedUser = await mk("revoked");
    const raceUser = await mk("race");
    const label = (email: string) => email.split("@")[0];
    const signIn = async (email: string): Promise<SupabaseClient> => {
      const c = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false },
      });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw new Error(`signIn ${label(email)}: ${error.message}`);
      return c;
    };

    const { data: company, error: companyError } = await admin
      .from("companies")
      .insert({
        owner_id: owner.id,
        slug: `invreplay-${stamp}`,
        name: "Invitation Replay Co",
        timezone: "UTC",
      })
      .select("id")
      .single();
    if (companyError) throw new Error(`company: ${companyError.message}`);
    const companyId = company.id as string;

    const ownerClient = await signIn(owner.email);
    const staffClient = await signIn(staff.email);
    const wrongClient = await signIn(wrong.email);

    const issue = async (email: string, raw: string) => {
      const { data, error } = await ownerClient.rpc(
        "issue_team_invitation" as never,
        { _email: email, _hash: hash(raw) } as never,
      );
      if (error) throw new Error(`issue: ${error.message}`);
      return data === true;
    };
    const accept = async (client: SupabaseClient, raw: string) => {
      const { data, error } = await client.rpc("accept_account_invitation", {
        _hash: hash(raw),
      });
      if (error) throw new Error(`accept: ${error.message}`);
      return data === true;
    };
    const inviteRow = async (raw: string) => {
      const { data, error } = await admin
        .from("invite_tokens")
        .select("id, role, single_use, consumed, consumed_at, revoked, expires_at, token_hash")
        .eq("token_hash", hash(raw))
        .maybeSingle();
      if (error) throw new Error(`invite readback: ${error.message}`);
      return data;
    };
    const count = async (table: string, filters: Record<string, string>): Promise<number> => {
      let q = admin.from(table).select("*", { count: "exact", head: true });
      for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
      const { count: n, error } = await q;
      if (error) throw new Error(`count ${table}: ${error.message}`);
      return n ?? 0;
    };
    const sideEffects = async (userId: string, inviteId: string) => ({
      memberships: await count("company_members", {
        company_id: companyId,
        user_id: userId,
      }),
      roles: await count("user_roles", { user_id: userId, role: "staff" }),
      acceptedAudits: await count("audit_log", {
        action: "staff.invitation_accepted",
        target_id: inviteId,
      }),
      issuedAudits: await count("audit_log", {
        action: "staff.invitation_issued",
        target_id: inviteId,
      }),
    });

    // R1 issuance + stored-row readback
    const t1 = token();
    check("R1 owner issues staff invitation", await issue(staff.email, t1));
    const issued = await inviteRow(t1);
    const ttlMs = issued ? Date.parse(issued.expires_at) - Date.now() : 0;
    check(
      "R1 stored invite is hash-only, single-use, unconsumed, ~72h expiry",
      !!issued &&
        issued.role === "staff" &&
        issued.single_use === true &&
        issued.consumed === false &&
        issued.revoked === false &&
        issued.token_hash === hash(t1) &&
        issued.token_hash !== t1 &&
        ttlMs > 71 * 3600_000 &&
        ttlMs <= 72 * 3600_000,
      `ttlHours=${(ttlMs / 3600_000).toFixed(2)}`,
    );
    if (!issued) throw new Error("invite row missing after issuance");

    // R2 wrong token, R3 wrong email — both denied, invite untouched
    check("R2 wrong-token acceptance denied", !(await accept(staffClient, token())));
    check("R3 wrong-email acceptance denied", !(await accept(wrongClient, t1)));
    const afterDenials = await inviteRow(t1);
    const wrongEffects = await sideEffects(wrong.id, issued.id);
    check(
      "R2/R3 denials leave invite unconsumed, no membership for wrong user",
      afterDenials?.consumed === false &&
        afterDenials?.consumed_at === null &&
        wrongEffects.memberships === 0 &&
        wrongEffects.acceptedAudits === 0,
    );

    // R4 single successful acceptance
    check("R4 invited staff accepts", await accept(staffClient, t1));

    // R5 independent readbacks
    const accepted = await inviteRow(t1);
    const effects = await sideEffects(staff.id, issued.id);
    const { data: member } = await admin
      .from("company_members")
      .select("role")
      .eq("company_id", companyId)
      .eq("user_id", staff.id)
      .maybeSingle();
    check(
      "R5 membership + user_roles + consumed + audit readbacks are singular",
      member?.role === "staff" &&
        effects.memberships === 1 &&
        effects.roles === 1 &&
        effects.acceptedAudits === 1 &&
        effects.issuedAudits === 1 &&
        accepted?.consumed === true &&
        accepted?.consumed_at !== null,
      `memberships=${effects.memberships} roles=${effects.roles} acceptedAudits=${effects.acceptedAudits} issuedAudits=${effects.issuedAudits}`,
    );

    // R6/R7 replay denial, R8 no duplicate side effects
    check("R6 replay by same user denied", !(await accept(staffClient, t1)));
    check("R7 replay by different user denied", !(await accept(wrongClient, t1)));
    const afterReplay = await inviteRow(t1);
    const replayEffects = await sideEffects(staff.id, issued.id);
    check(
      "R8 replays add no duplicate membership/role/audit side effects",
      replayEffects.memberships === 1 &&
        replayEffects.roles === 1 &&
        replayEffects.acceptedAudits === 1 &&
        replayEffects.issuedAudits === 1 &&
        afterReplay?.consumed === true &&
        afterReplay?.consumed_at === accepted?.consumed_at,
      `memberships=${replayEffects.memberships} roles=${replayEffects.roles} acceptedAudits=${replayEffects.acceptedAudits}`,
    );

    // R9 expired invitation denied, no side effects
    const tExpired = token();
    if (!(await issue(expiredUser.email, tExpired))) {
      throw new Error("expired-fixture issuance refused");
    }
    const expiredRow = await inviteRow(tExpired);
    await admin
      .from("invite_tokens")
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("token_hash", hash(tExpired));
    const expiredClient = await signIn(expiredUser.email);
    const expiredDenied = !(await accept(expiredClient, tExpired));
    const expiredEffects = await sideEffects(expiredUser.id, expiredRow!.id);
    check(
      "R9 expired invitation denied with no side effects",
      expiredDenied &&
        expiredEffects.memberships === 0 &&
        expiredEffects.roles === 0 &&
        expiredEffects.acceptedAudits === 0,
    );

    // R10 revoked invitation denied, no side effects
    const tRevoked = token();
    if (!(await issue(revokedUser.email, tRevoked))) {
      throw new Error("revoked-fixture issuance refused");
    }
    const revokedRow = await inviteRow(tRevoked);
    await admin
      .from("invite_tokens")
      .update({ revoked: true, revoked_at: new Date().toISOString() })
      .eq("token_hash", hash(tRevoked));
    const revokedClient = await signIn(revokedUser.email);
    const revokedDenied = !(await accept(revokedClient, tRevoked));
    const revokedEffects = await sideEffects(revokedUser.id, revokedRow!.id);
    check(
      "R10 revoked invitation denied with no side effects",
      revokedDenied &&
        revokedEffects.memberships === 0 &&
        revokedEffects.roles === 0 &&
        revokedEffects.acceptedAudits === 0,
    );

    // R11 concurrent double-accept: exactly one wins
    const tRace = token();
    if (!(await issue(raceUser.email, tRace))) {
      throw new Error("race-fixture issuance refused");
    }
    const raceRow = await inviteRow(tRace);
    const raceClientA = await signIn(raceUser.email);
    const raceClientB = await signIn(raceUser.email);
    const raceResults = await Promise.all([accept(raceClientA, tRace), accept(raceClientB, tRace)]);
    const raceEffects = await sideEffects(raceUser.id, raceRow!.id);
    const raceInvite = await inviteRow(tRace);
    check(
      "R11 concurrent accepts: exactly one succeeds, side effects singular",
      raceResults.filter(Boolean).length === 1 &&
        raceEffects.memberships === 1 &&
        raceEffects.roles === 1 &&
        raceEffects.acceptedAudits === 1 &&
        raceInvite?.consumed === true,
      `succeeded=${raceResults.filter(Boolean).length}/2 memberships=${raceEffects.memberships} roles=${raceEffects.roles} acceptedAudits=${raceEffects.acceptedAudits}`,
    );
  } finally {
    await stack.cleanup();
  }
  const failed = results.filter(([, ok]) => !ok);
  console.log(`INVITATION_REPLAY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
