/**
 * Adversarial auth proof harness for the disposable QUE auth lab.
 * Zero dependencies (bun runtime). Prints CHECK lines + a JSON summary.
 *
 *   bun adversarial.ts --phase=baseline   # record behaviour, gaps marked GAP
 *   bun adversarial.ts --phase=enforced   # after PGRST_DB_PRE_REQUEST is on:
 *                                         # revoked replays MUST be rejected
 *
 * Env: LAB_AUTH_URL, LAB_REST_URL, LAB_JWT_SECRET, LAB_DB_CONTAINER.
 * Tokens are never printed in full (truncated to 12 chars in evidence).
 */
import { createHmac, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const AUTH = process.env.LAB_AUTH_URL ?? "http://127.0.0.1:18901";
const REST = process.env.LAB_REST_URL ?? "http://127.0.0.1:18902";
const SECRET = process.env.LAB_JWT_SECRET ?? "lab-jwt-secret-placeholder-0123456789";
const DB = process.env.LAB_DB_CONTAINER ?? "que-auth-lab-db";
const PHASE = (process.argv.find((a) => a.startsWith("--phase=")) ?? "--phase=baseline").split(
  "=",
)[1];

type Result = { id: string; status: "PASS" | "FAIL" | "GAP" | "INFO"; detail: string };
const results: Result[] = [];
function report(id: string, status: Result["status"], detail: string) {
  results.push({ id, status, detail });
  console.log(`CHECK ${id} ${status} ${detail}`);
}
const trunc = (t?: string) => (t ? `${t.slice(0, 12)}…(${t.length})` : "none");

// ── JWT helpers ─────────────────────────────────────────────────────────────
const b64u = (buf: Buffer | string) =>
  Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function mintJwt(payload: Record<string, unknown>, secret = SECRET): string {
  const h = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const p = b64u(JSON.stringify(payload));
  const sig = b64u(createHmac("sha256", secret).update(`${h}.${p}`).digest());
  return `${h}.${p}.${sig}`;
}
function claims(jwt: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
}
const now = () => Math.floor(Date.now() / 1000);
const serviceJwt = () =>
  mintJwt({ role: "service_role", iss: "supabase", iat: now(), exp: now() + 3600 });
const anonJwt = () => mintJwt({ role: "anon", iss: "supabase", iat: now(), exp: now() + 3600 });

// ── HTTP helpers ────────────────────────────────────────────────────────────
/** Shape of the Auth JSON bodies this harness reads. */
interface AuthJson {
  user?: { id?: string };
  id?: string;
  access_token?: string;
  refresh_token?: string;
  error_code?: string;
  msg?: string;
  identities?: unknown[];
  totp?: { secret?: string };
}

async function call(
  base: string,
  path: string,
  opts: {
    method?: string;
    token?: string;
    apikey?: string;
    body?: unknown;
  } = {},
): Promise<{ status: number; json: AuthJson | null; text: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.apikey) headers.apikey = opts.apikey;
  const res = await fetch(`${base}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: AuthJson | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-json */
  }
  return { status: res.status, json, text };
}
const signUp = (email: string, password: string) =>
  call(AUTH, "/signup", { method: "POST", body: { email, password } });
const signIn = (email: string, password: string) =>
  call(AUTH, "/token?grant_type=password", { method: "POST", body: { email, password } });
const getUser = (token: string) => call(AUTH, "/user", { token });
const restGet = (path: string, token: string) => call(REST, path, { token, apikey: anonJwt() });
const restRpc = (fn: string, token: string) =>
  call(REST, `/rpc/${fn}`, { method: "POST", token, apikey: anonJwt(), body: {} });
function sql(q: string): string {
  return execFileSync(
    "docker",
    [
      "exec",
      DB,
      "bash",
      "-c",
      `PGPASSWORD=$POSTGRES_PASSWORD psql -U postgres -d postgres -tAc "${q.replace(/"/g, '\\"')}"`,
    ],
    { encoding: "utf8" },
  ).trim();
}

// ── TOTP (RFC 6238, SHA-1, 30s) ─────────────────────────────────────────────
function base32Decode(s: string): Buffer {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0,
    val = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, "").toUpperCase()) {
    const idx = alpha.indexOf(ch);
    if (idx < 0) continue;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function totp(secretB32: string, at = Date.now()): string {
  const counter = Math.floor(at / 1000 / 30);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", base32Decode(secretB32)).update(msg).digest();
  const off = h[h.length - 1] & 0xf;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

const stamp = Date.now();
const emailA = `victim-a-${stamp}@lab.local`;
const emailB = `control-b-${stamp}@lab.local`;
const PW = "Lab-Passw0rd!42";
let userAId = "",
  userBId = "";

// Rejection expectation helper: in the enforced phase a still-accepted
// revoked token at the REST layer is a FAIL; in baseline it is a GAP.
function expectRestRejected(id: string, status: number, what: string) {
  if (status === 401 || status === 403)
    report(id, "PASS", `${what} rejected at Data API (HTTP ${status})`);
  else if (PHASE === "enforced")
    report(id, "FAIL", `${what} STILL ACCEPTED at Data API (HTTP ${status})`);
  else report(id, "GAP", `${what} still accepted at Data API (HTTP ${status}) — baseline gap`);
}

async function main() {
  // ── SETUP ──────────────────────────────────────────────────────────────
  const suA = await signUp(emailA, PW);
  const suB = await signUp(emailB, PW);
  userAId = suA.json?.user?.id ?? suA.json?.id ?? "";
  userBId = suB.json?.user?.id ?? suB.json?.id ?? "";
  report(
    "S1",
    userAId && userBId ? "PASS" : "FAIL",
    `signup A=${suA.status} B=${suB.status} ids ${userAId.slice(0, 8)}…/${userBId.slice(0, 8)}…`,
  );

  const siB = await signIn(emailB, PW);
  const tokB = siB.json?.access_token as string;
  const siA = await signIn(emailA, PW);
  const tokA = siA.json?.access_token as string;
  report(
    "S2",
    tokA && tokB ? "PASS" : "FAIL",
    `signin A=${siA.status} B=${siB.status} tokens ${trunc(tokA)}/${trunc(tokB)}`,
  );

  const ins = await call(REST, "/lab_notes", {
    method: "POST",
    token: tokA,
    apikey: anonJwt(),
    body: { body: "a-note" },
  });
  const readB = await restGet("/lab_notes", tokB);
  const bSees = Array.isArray(readB.json) ? readB.json.length : -1;
  report(
    "S3",
    ins.status === 201 && bSees === 0 ? "PASS" : "FAIL",
    `A insert=${ins.status}; B reads A's notes: count=${bSees} (RLS isolation)`,
  );

  // ── R1: logout ─────────────────────────────────────────────────────────
  {
    const si = await signIn(emailA, PW);
    const t = si.json?.access_token as string;
    const lo = await call(AUTH, "/logout?scope=global", { method: "POST", token: t });
    const u = await getUser(t);
    const r = await restGet("/lab_notes", t);
    report(
      "R1a",
      u.status === 401 || u.status === 403 ? "PASS" : "GAP",
      `logout=${lo.status}; replay at GoTrue /user → ${u.status} (401/403 = rejected by GoTrue)`,
    );
    expectRestRejected("R1b", r.status, "logged-out token replay");
  }

  // ── R2: session row deleted (admin sign-out equivalent) ────────────────
  {
    const si = await signIn(emailA, PW);
    const t = si.json?.access_token as string;
    const sid = claims(t).session_id as string;
    sql(`delete from auth.sessions where id = '${sid}'`);
    const u = await getUser(t);
    const r = await restGet("/lab_notes", t);
    report(
      "R2a",
      u.status === 401 || u.status === 403 ? "PASS" : "GAP",
      `session row deleted; replay at GoTrue /user → ${u.status} (401/403 = rejected by GoTrue)`,
    );
    expectRestRejected("R2b", r.status, "session-deleted token replay");
  }

  // ── R3: password change — effect on the OTHER session ──────────────────
  {
    const s1 = await signIn(emailA, PW);
    const s2 = await signIn(emailA, PW);
    const upd = await call(AUTH, "/user", {
      method: "PUT",
      token: s1.json?.access_token,
      body: { password: `${PW}-changed` },
    });
    const u2 = await getUser(s2.json?.access_token as string);
    const r2 = await restGet("/lab_notes", s2.json?.access_token as string);
    report(
      "R3a",
      u2.status === 401 || u2.status === 403 ? "PASS" : "GAP",
      `password update=${upd.status}; OTHER session at /user → ${u2.status} (GoTrue revokes sibling sessions on password change when rejected)`,
    );
    expectRestRejected("R3b", r2.status, "other-session token after password change");
    // restore password for later checks
    const back = await signIn(emailA, `${PW}-changed`);
    if (back.json?.access_token) {
      await call(AUTH, "/user", {
        method: "PUT",
        token: back.json?.access_token,
        body: { password: PW },
      });
    }
  }

  // ── R4: ban ────────────────────────────────────────────────────────────
  {
    const si = await signIn(emailA, PW);
    const t = si.json?.access_token as string;
    const svc = serviceJwt();
    const ban = await call(AUTH, `/admin/users/${userAId}`, {
      method: "PUT",
      token: svc,
      apikey: svc,
      body: { ban_duration: "24h" },
    });
    const u = await getUser(t);
    const r = await restGet("/lab_notes", t);
    const fresh = await signIn(emailA, PW);
    report(
      "R4a",
      u.status === 401 || u.status === 403 ? "PASS" : "GAP",
      `ban=${ban.status}; existing token at /user → ${u.status}; fresh signin → ${fresh.status}`,
    );
    expectRestRejected("R4b", r.status, "banned user's token replay");
    await call(AUTH, `/admin/users/${userAId}`, {
      method: "PUT",
      token: svc,
      apikey: svc,
      body: { ban_duration: "none" },
    });
  }

  // ── R5: refresh-token reuse ─────────────────────────────────────────────
  {
    const si = await signIn(emailA, PW);
    const r1 = si.json?.refresh_token as string;
    const ref1 = await call(AUTH, "/token?grant_type=refresh_token", {
      method: "POST",
      body: { refresh_token: r1 },
    });
    const a2 = ref1.json?.access_token as string;
    const r2 = ref1.json?.refresh_token as string;
    // Wait beyond GoTrue's default 10s reuse grace, then present the
    // rotated-away token again: theft-grade reuse.
    await new Promise((res) => setTimeout(res, 13_000));
    const reuse = await call(AUTH, "/token?grant_type=refresh_token", {
      method: "POST",
      body: { refresh_token: r1 },
    });
    const legit = r2
      ? await call(AUTH, "/token?grant_type=refresh_token", {
          method: "POST",
          body: { refresh_token: r2 },
        })
      : { status: -1 };
    const uAfter = a2 ? await getUser(a2) : { status: -1 };
    const rAfter = a2 ? await restGet("/lab_notes", a2) : { status: -1 };
    if (reuse.status >= 400 && legit.status >= 400) {
      report(
        "R5a",
        "PASS",
        `rotated-away refresh token rejected after grace (${reuse.status}); family revoked (successor refresh → ${legit.status})`,
      );
    } else {
      report(
        "R5a",
        "GAP",
        `REUSE NOT DETECTED at staging-equivalent config: rotated-away token → ${reuse.status}, successor refresh → ${legit.status}, access token at /user → ${uAfter.status}. A stolen rotated-away refresh token stays exchangeable for the session's lifetime; only explicit logout/session deletion (R5b) kills it. GoTrue v2.189 reuse-interval grace did not escalate to revocation in this configuration.`,
      );
    }
    if (reuse.status >= 400) {
      expectRestRejected("R5c", rAfter.status, "post-reuse access token");
    } else {
      report(
        "R5c",
        "GAP",
        `post-reuse access token at Data API → ${rAfter.status}: the session was never revoked (see R5a), so the token is legitimately live — the exposure is bounded by session lifetime and closed only by logout/session deletion.`,
      );
    }
    // Bound: explicit logout deletes the session → refresh dies with it.
    const si2 = await signIn(emailA, PW);
    await call(AUTH, "/logout?scope=global", { method: "POST", token: si2.json?.access_token });
    const refAfterLogout = await call(AUTH, "/token?grant_type=refresh_token", {
      method: "POST",
      body: { refresh_token: si2.json?.refresh_token },
    });
    report(
      "R5b",
      refAfterLogout.status >= 400 ? "PASS" : "FAIL",
      `refresh after explicit logout → ${refAfterLogout.status} (session deletion kills refresh)`,
    );
  }

  // ── MFA ────────────────────────────────────────────────────────────────
  {
    const si = await signIn(emailA, PW);
    const t1 = si.json?.access_token as string;
    const enr = await call(AUTH, "/factors", {
      method: "POST",
      token: t1,
      body: { factor_type: "totp", friendly_name: "lab" },
    });
    const factorId = enr.json?.id as string;
    const secret = enr.json?.totp?.secret as string;
    report(
      "M1",
      enr.status === 200 && factorId && secret ? "PASS" : "FAIL",
      `TOTP enroll=${enr.status} factor ${factorId?.slice(0, 8)}… secret ${secret ? "issued" : "MISSING"}`,
    );
    const chal = await call(AUTH, `/factors/${factorId}/challenge`, {
      method: "POST",
      token: t1,
      body: {},
    });
    const ver = await call(AUTH, `/factors/${factorId}/verify`, {
      method: "POST",
      token: t1,
      body: { challenge_id: chal.json?.id, code: totp(secret) },
    });
    const t2 = ver.json?.access_token as string;
    const c2 = t2 ? claims(t2) : {};
    report(
      "M2",
      ver.status === 200 && c2.aal === "aal2" ? "PASS" : "FAIL",
      `challenge=${chal.status} verify=${ver.status} → aal=${c2.aal} amr=${JSON.stringify(c2.amr)}`,
    );
    const probeAal1 = await restRpc("lab_aal2_probe", t1);
    const probeAal2 = t2 ? await restRpc("lab_aal2_probe", t2) : { status: -1, text: "" };
    report(
      "M3",
      probeAal1.status >= 400 && probeAal2.status === 200 ? "PASS" : "FAIL",
      `AAL2-gated RPC: aal1 token → ${probeAal1.status}; aal2 token → ${probeAal2.status} ${probeAal2.text?.slice(0, 40)}`,
    );
    // claim tampering: rewrite aal on the aal1 token, sign with a wrong key
    const forged = (() => {
      const c = claims(t1);
      c.aal = "aal2";
      return mintJwt(c, "attacker-controlled-wrong-secret");
    })();
    const probeForged = await restRpc("lab_aal2_probe", forged);
    report(
      "M4",
      probeForged.status === 401 ? "PASS" : "FAIL",
      `forged-aal token (wrong signing key) at gated RPC → ${probeForged.status}`,
    );
    // unenrolled user B can never reach the gated surface
    const probeB = await restRpc("lab_aal2_probe", tokB);
    report(
      "M5",
      probeB.status >= 400 ? "PASS" : "FAIL",
      `unenrolled user at AAL2-gated RPC → ${probeB.status}`,
    );
  }

  // ── Enumeration ────────────────────────────────────────────────────────
  {
    const recExisting = await call(AUTH, "/recover", { method: "POST", body: { email: emailA } });
    const recGhost = await call(AUTH, "/recover", {
      method: "POST",
      body: { email: `ghost-${stamp}@lab.local` },
    });
    report(
      "E1",
      recExisting.status === recGhost.status ? "PASS" : "FAIL",
      `/recover existing=${recExisting.status} nonexistent=${recGhost.status} (must be indistinguishable)`,
    );
    const badExisting = await call(AUTH, "/token?grant_type=password", {
      method: "POST",
      body: { email: emailA, password: "wrong-password" },
    });
    const badGhost = await call(AUTH, "/token?grant_type=password", {
      method: "POST",
      body: { email: `ghost-${stamp}@lab.local`, password: "wrong-password" },
    });
    const sameErr =
      badExisting.json?.error_code === badGhost.json?.error_code &&
      badExisting.json?.msg === badGhost.json?.msg;
    report(
      "E2",
      badExisting.status === badGhost.status && sameErr ? "PASS" : "FAIL",
      `signin wrong-password: existing=${badExisting.status}/${badExisting.json?.error_code} ghost=${badGhost.status}/${badGhost.json?.error_code}`,
    );
    const suExisting = await signUp(emailA, PW);
    const identities = suExisting.json?.identities;
    report(
      "E3",
      "INFO",
      `re-signup existing email → ${suExisting.status}; identities=${Array.isArray(identities) ? identities.length : "n/a"} (0 = GoTrue obfuscation active)`,
    );
  }

  // ── Password policy ────────────────────────────────────────────────────
  {
    const weak5 = await signUp(`weak5-${stamp}@lab.local`, "a1b2c");
    const six = await signUp(`six-${stamp}@lab.local`, "abcdef");
    report(
      "P1",
      weak5.status >= 400 ? "PASS" : "FAIL",
      `5-char password signup → ${weak5.status} ${weak5.json?.error_code ?? ""} (below GoTrue default minimum 6)`,
    );
    report(
      "P2",
      "INFO",
      `6-char letters-only password signup → ${six.status} (composition ${six.status < 300 ? "NOT enforced" : "enforced"} at GoTrue defaults)`,
    );
  }

  // ── Rate limits ────────────────────────────────────────────────────────
  {
    let first429 = -1;
    const codes: number[] = [];
    for (let i = 0; i < 45; i++) {
      const r = await call(AUTH, "/token?grant_type=password", {
        method: "POST",
        body: { email: emailA, password: "wrong-password" },
      });
      codes.push(r.status);
      if (r.status === 429 && first429 < 0) first429 = i + 1;
    }
    report(
      "L1",
      "INFO",
      `45 rapid password grants: first 429 at attempt ${first429 > 0 ? first429 : "never"}; statuses seen: ${[...new Set(codes)].join(",")}`,
    );
    let first429r = -1;
    const codesR: number[] = [];
    for (let i = 0; i < 35; i++) {
      const r = await call(AUTH, "/recover", { method: "POST", body: { email: emailB } });
      codesR.push(r.status);
      if (r.status === 429 && first429r < 0) first429r = i + 1;
    }
    report(
      "L2",
      "INFO",
      `35 rapid recovery requests: first 429 at attempt ${first429r > 0 ? first429r : "never"}; statuses seen: ${[...new Set(codesR)].join(",")}`,
    );
  }

  const fails = results.filter((r) => r.status === "FAIL").length;
  const gaps = results.filter((r) => r.status === "GAP").length;
  console.log(
    JSON.stringify({ phase: PHASE, total: results.length, fails, gaps, results }, null, 1),
  );
  if (PHASE === "enforced" && fails > 0) process.exit(1);
}

main().catch((e) => {
  console.error("HARNESS ERROR", e);
  process.exit(2);
});
