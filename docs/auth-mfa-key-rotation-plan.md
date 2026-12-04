# Legacy MFA-Secret Migration + Auth Key-Rotation Plan

Status: **PLAN ONLY** — nothing in this document has been executed. Produced
by the platform auth & session enforcement round (2026-12-04). Every step
that touches a live environment requires the owner's explicit approval named
for that step. Secret *values* are never recorded here — only locations,
formats and counts.

## 1. Inventory — what exists today (evidence, 2026-12-04)

QUE currently has **two parallel MFA systems, and neither one challenges a
user at sign-in or gates any sensitive operation** (full call-graph audit in
`docs/handoffs/muse-frontend.md`, auth round section):

**System A — legacy custom MFA ("Phase 27", migration `20260818000011`)**
- `public.mfa_secrets` — TOTP secrets stored as **plaintext Base32** in a
  `TEXT` column. The migration comments claim "(encrypted via Supabase Vault
  in production)"; the enrollment code (`src/lib/mfa-enrollment.server.ts`)
  inserts the raw secret and never touches Vault or the repo's own
  AES-256-GCM helper (`src/lib/secret-encryption.server.ts`). **The comment
  is false; the secrets are plaintext at rest.** RLS lets a user read their
  own row (including the secret) through the Data API.
- `public.recovery_codes` — one-time backup codes, SHA-256 hashed (this part
  is sound).
- Hand-rolled RFC 6238 TOTP (`src/lib/totp.server.ts`).
- Wiring: enrollment/status/disable only, from server functions inside
  `src/routes/_authenticated/account.security.tsx`. `verifyMfaTotp`,
  `consumeRecoveryCode` and `checkMfaRequiredForLogin` have **zero production
  callers**. Disable requires no step-up confirmation.
- Data (staging, 2026-12-04): `mfa_secrets` 0 rows, `recovery_codes` 0 rows.
  **Nobody is enrolled.** (Production must be re-censused at execution time;
  do not assume it is also zero.)

**System B — native GoTrue MFA**
- `auth.mfa_factors` — 0 rows on staging. Client-side enrollment exists
  (`dashboard.security.tsx`, `u.$slug.account.tsx`); nothing reads the
  resulting AAL after enrollment.
- Proven working end-to-end this round in the disposable lab
  (enroll → challenge → verify → `aal2` + `amr: totp`; AAL-gated RPC rejects
  AAL1 and forged-claim tokens). See `docs/evidence/auth-enforcement/`.
- Server-side assurance machinery shipped this round:
  `requireAal2` / `assertAal2` (`src/lib/session-guard.server.ts`).

**Related dead machinery**
- `company_settings.mfa_required` toggle + `isMfaEnforced()` — never
  consulted by any login path.
- `invite-hygiene.server.ts` step-up helpers record confirmations **without
  verifying any credential** (admitted in its own comment). Must not be wired
  as an authentication control in this state.

## 2. Migration path — retire System A, standardize on GoTrue MFA

Because System A never challenges anyone, its enrollments provide **zero**
actual protection today. There is therefore nothing to "dual-run": a legacy
enrollment can be retired without weakening anyone's security, and affected
users simply enroll fresh in GoTrue MFA. Sequence:

1. **Census (read-only, per environment).** Count `mfa_secrets` rows by
   `active`, and `auth.mfa_factors` rows. Staging is 0/0 (done). Production
   census needs owner approval (read-only).
2. **Freeze legacy enrollment.** Disable the `startMfaEnrollment` path in
   `account.security.tsx`'s server functions (frontend-lane file — Codex or
   an approved frontend slice) so no new plaintext secrets are created.
3. **Notify + re-enroll.** Any user found enrolled in System A at census is
   told their legacy enrollment is being retired and is directed to the
   GoTrue enrollment that already exists in the security pages.
4. **Retire the code.** Remove `mfa-enrollment.server.ts` / `totp.server.ts`
   call paths (keep the files' git history; delete via a reviewed PR).
5. **Drop the tables (point of no return).** Migration dropping
   `public.mfa_secrets` + `public.recovery_codes`, taken only after a
   verified backup of both tables and a final census showing the freeze
   held. Rollback before this step is trivial (unfreeze); after it, rollback
   means restoring the backup — and since the secrets were plaintext, the
   correct post-drop posture is "legacy enrollments are gone", not restore.
6. **Recovery codes with GoTrue MFA — owner decision.** GoTrue has no
   native recovery codes. If the product wants backup codes alongside
   GoTrue TOTP, that is a new designed feature (hashed storage already
   proven in System A's `recovery_codes` design), not a migration step.

## 3. Key-rotation plan — auth-relevant keys

Blast radii are stated plainly; none of these rotations is safe to improvise.

| Key | What depends on it | Blast radius of rotation |
|---|---|---|
| `GOTRUE_JWT_SECRET` | Signs every access token; the `anon` and `service_role` keys are JWTs signed with it; GoTrue encrypts stored MFA factor secrets under a key derived from it | **Total.** All live sessions invalidated (every user signed out everywhere), anon/service_role keys must be re-issued and redeployed in the same window, **all enrolled TOTP factors become unreadable → forced MFA re-enrollment for every MFA user** |
| `anon` key (derived JWT) | Browser clients, public API calls, Kong config, app env | Public surfaces break until the new key is deployed everywhere; no session impact |
| `service_role` key (derived JWT) | Server functions' admin client, scripts, QA harnesses, SCIM/server jobs | Backend admin paths break until redeployed; treat as a credential: it bypasses RLS |
| SMTP credentials (adjacent) | GoTrue mailer (recovery/invite mail) + app mail | Mail stops until updated in both places |

**Rotation order (per environment, staging rehearsed first):**
1. Owner approval for the environment + maintenance window (JWT-secret
   rotation signs everyone out — schedule it like a deploy).
2. Generate the new secret server-side; never transit it through chat or
   tickets.
3. Re-issue `anon` + `service_role` JWTs against the new secret.
4. Update, in one pass: the stack `.env` (auth + rest + storage + realtime
   derive from it), the app service env (`/etc/que*.env`), Kong consumers if
   keyed, and any script/harness env files.
5. Recreate the auth + rest services; verify health, sign-in, a Data API
   read with each key class, and one server function.
6. Communicate the forced sign-out; expect an MFA re-enrollment wave if any
   factors exist by then.
7. Record completion (date, environment, approver) in the decision register
   — never the values.

**Standing constraint:** the owner deferred credential rotation "until
production" (2026-11-16) and later marked the related revocations optional
(2026-11-30). This plan does not override those decisions; it sequences the
work so it can be executed in one window when called.

## 4. What this round changed vs. what remains planned

Changed now: revoked-session enforcement (DB hook + server-function guard),
AAL2 machinery, invite-consume atomicity, staging config corrections
(phone signup off). Remaining planned (this document): legacy-MFA retirement
(§2) and any key rotation (§3) — both owner-gated, neither started.
