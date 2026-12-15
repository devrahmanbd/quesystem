# GoTrue provider protections — repo values + production apply (owner-gated)

Status: values are stated in `supabase/config.toml` (local/disposable
source of truth) as of the auth/ingress completion round (2026-12-15,
Item 4c / OD-AUTH-2). **Production has not been changed by that round.**
Production GoTrue is self-hosted; its environment lives outside this
repo, so applying these values there is an operations step for the
owner (or an explicitly authorized release), from their own terminal.

## Why

The 2026-12-04 auth round verified against a disposable lab matching
the then-staging configuration: no `RATE_LIMIT_*`, `PASSWORD_*` or
`SECURITY_*` keys were set, so GoTrue v2.189 defaults were the posture —
no 429 in 45 rapid password grants, password minimum 6 with no
composition, secure email change off, phone signup enabled with no SMS
provider and no code usage (corrected on staging then; staging has
since been torn down). The app-level guard
(`src/lib/auth-protection.functions.ts`, 5/email+IP and 50/IP per
15 min, fail-closed) is a compensating control on the login routes,
not a substitute for provider limits on direct GoTrue calls.

## Values (repo) and production env mapping

| Concern | `supabase/config.toml` | Production GoTrue env |
|---|---|---|
| Password minimum | `minimum_password_length = 8` | `GOTRUE_PASSWORD_MIN_LENGTH=8` |
| Password composition | `password_requirements = "letters_digits"` | `GOTRUE_PASSWORD_REQUIRED_CHARACTERS=abcdefghijklmnopqrstuvwxyz:ABCDEFGHIJKLMNOPQRSTUVWXYZ:0123456789` |
| Sign-in/sign-up rate | `sign_in_sign_ups = 30` /5 min/IP | `GOTRUE_RATE_LIMIT_SIGN_IN_SIGN_UPS=30` |
| Token verification rate | `token_verifications = 30` /5 min/IP | `GOTRUE_RATE_LIMIT_VERIFY=30` |
| Token refresh rate | `token_refresh = 150` /5 min/IP | `GOTRUE_RATE_LIMIT_TOKEN_REFRESH=150` |
| Email send rate | `email_sent = 10` /hour | `GOTRUE_RATE_LIMIT_EMAIL_SENT=10` |
| SMS send rate | `sms_sent = 30` /hour | `GOTRUE_RATE_LIMIT_SMS_SENT=30` |
| Anonymous rate | `anonymous_users = 30` /hour/IP | `GOTRUE_RATE_LIMIT_ANONYMOUS_USERS=30` |
| Secure email change | `double_confirm_changes = true` | `GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED=true` |
| Secure password change | `secure_password_change = true` | `GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION=true` |
| Refresh rotation | `enable_refresh_token_rotation = true`, reuse interval 10s | `GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true`, `GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=10` |
| Phone signup | `[auth.sms] enable_signup = false` | `GOTRUE_EXTERNAL_PHONE_ENABLED=false` (and `ENABLE_PHONE_SIGNUP=false` in the stack env template) |
| Anonymous sign-ins | `enable_anonymous_sign_ins = false` | `GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=false` |
| Native TOTP MFA | `[auth.mfa.totp] enroll/verify = true` | `GOTRUE_MFA_TOTP_ENROLL_ENABLED=true`, `GOTRUE_MFA_TOTP_VERIFY_ENABLED=true` |

Notes:

- Password policy applies to new passwords and password changes;
  existing passwords keep working. The business UI already requires
  8+; the customer login input intentionally keeps a lower client
  minimum so existing shorter passwords can still sign in — the
  provider enforces the policy on signup/change and the error is
  surfaced.
- Email confirmation (`enable_confirmations`) stays **off** until SMTP
  placement (gate 7) is proven end-to-end; enabling it first would
  strand signups. That remains an owner decision tied to gate 7.
- Refresh-token reuse: GoTrue v2.189 does not detect theft-grade reuse
  of a rotated-away refresh token (OD-AUTH-3, verified in the lab).
  Rotation + a short reuse interval bound, but do not eliminate, that
  window; explicit logout kills refresh immediately and session
  revocation is enforced server-side (migration 20261204140000).

## Applying to production (owner, when called)

1. Back up the stack env file.
2. Set the env values above (no secret values are involved).
3. Recreate only the auth service; verify health, one password
   sign-in, one recovery request, and that rapid repeated sign-in
   failures eventually return 429.
4. Record date/approver in the decision register.

## Google sign-in broker residual (OD-AUTH-4)

Google sign-in (customer login only, `src/routes/u.$slug.login.tsx`)
goes through the external Lovable broker (`@lovable.dev/cloud-auth-js`,
`src/integrations/lovable/index.ts`): the OAuth exchange happens inside
that package/hosted broker, tokens are returned to the browser and
installed via `supabase.auth.setSession`. No OAuth provider is
configured in QUE's own GoTrue. Consequences that cannot be fixed from
this repo:

- The token exchange is not auditable from QUE code or logs; QUE
  cannot verify broker-side handling, redirect validation, or token
  custody between Google and the browser.
- Availability and account posture depend on the broker; if it is
  withdrawn or changes terms, Google sign-in breaks with no QUE-side
  fallback.
- Broker-issued sessions are ordinary GoTrue sessions once installed,
  so session revocation, active-session enforcement and tenant binding
  apply exactly as for password sessions (verified in-repo mitigations:
  `requireActiveSession` on customer functions, bind refusal for
  privileged members, link-suppression tombstones).
- Google sessions are AAL1 like every other sign-in; they confer no
  super-admin access (super-admin surfaces additionally require the
  email whitelist and AAL2 native MFA step-up).

The durable fix is native GoTrue Google OAuth (provider configured in
QUE's GoTrue with QUE-owned client credentials) or removing Google
sign-in. That is an owner product/operations decision; until then this
residual is accepted explicitly, not silently.
