# SSRF Remediation and Supabase Isolation Verification Runbook

## 1. Patch applied

The calendar integrations now use a shared server-only policy in `src/lib/server-url-policy.ts`. The policy performs the following checks before any outbound request:

| Control | Behavior |
|---|---|
| Scheme | Allows `https:` by default. `http:` is permitted only when `ALLOW_INSECURE_CALENDAR_HTTP=1` is explicitly set for a controlled development environment. `webcal:` is normalized to `https:`. |
| Inline credentials | Rejects URLs containing a username or password. Credentials are supplied only through the authenticated function arguments. |
| Port | Allows the default port or `443` for HTTPS and `80` for explicitly enabled HTTP. Custom ports are rejected. |
| DNS/IP safety | Resolves A and AAAA records and rejects loopback, link-local, private RFC1918, CGNAT, documentation, multicast, IPv6 ULA, IPv6 link-local, and reserved addresses. Literal IPs are checked without DNS. |
| Redirects | Uses `redirect: "manual"` and rejects all 3xx responses. Credentials are never forwarded to an unvalidated redirect target. |
| Timeout | Uses a bounded abort signal, defaulting to 10 seconds and clamped to a safe 1–60 second range. |
| Response size | Reads iCal responses through a bounded stream reader with a 2 MiB default cap and checks `Content-Length` before reading. |
| Content type | iCal accepts `text/calendar` or `text/plain`; unexpected content types are rejected. |
| Error disclosure | Upstream status bodies and response text are not returned in application errors. Logs receive only stable, non-secret error categories. |

`src/lib/ical-parser.server.ts` now validates the feed URL before constructing the Basic-auth header, makes a manual-redirect request with a timeout, validates the response type, and reads the body through the bounded reader. `src/lib/caldav.server.ts` applies the same policy to both PUT and DELETE, preserving the expected idempotent statuses `201`, `204`, `404`, and `412`.

The focused regression suite is `tests/unit/server-url-policy.test.ts`. It covers insecure schemes, inline credentials, non-standard ports, IPv4 and IPv6 private addresses, redirects, and response-size limits.

## 2. Required production configuration

Do not set `ALLOW_INSECURE_CALENDAR_HTTP` in production. Use HTTPS CalDAV/iCal endpoints only. For local development against a deliberately isolated HTTP fixture, use the variable only in that process:

```bash
ALLOW_INSECURE_CALENDAR_HTTP=1 npm run dev
```

The production process should use a validated secret manager or deployment environment, not a tracked `.env` file. Remove the tracked `.env`, rotate every value that has ever been real, and add only a non-secret `.env.example` containing variable names and placeholders.

## 3. Supabase variables for isolation suites

The RLS and cross-tenant Playwright tests require the public Supabase URL and publishable/anonymous key. They must not receive a service-role key. The application server may separately require its own server-side variables, but those must never be passed into browser tests.

Create an untracked local test file such as `/home/ubuntu/quesystem2-full/.env.e2e.local` with values from the **self-hosted Supabase test project**:

```dotenv
# Required by tests/e2e/rls-regression.spec.ts and tests/e2e/cross-tenant.spec.ts
VITE_SUPABASE_URL=https://supabase-test.internal.example
VITE_SUPABASE_PUBLISHABLE_KEY=replace-with-the-test-project-anon-or-publishable-key

# Optional aliases accepted by the test files; prefer the VITE_* names above.
# SUPABASE_URL=https://supabase-test.internal.example
# SUPABASE_PUBLISHABLE_KEY=replace-with-the-test-project-anon-or-publishable-key

# Used by the app server if the test target needs server-side Supabase access.
# Keep this in the server process only; never export it to browser tests.
SUPABASE_SERVICE_ROLE_KEY=replace-with-test-project-service-role-key

# Test target
BASE_URL=http://127.0.0.1:8080
NODE_ENV=test
```

The URL must be the API URL for the self-hosted Supabase project, normally the URL that exposes the Kong/API gateway, not the PostgreSQL connection string and not the Studio URL. The publishable key must be the `anon`/publishable key for that same project. The RLS tests intentionally use only this key and no authenticated session for their anonymous assertions.

Before running tests, verify that the variables are present without printing their values:

```bash
cd /home/ubuntu/quesystem2-full
set -a
. ./.env.e2e.local
set +a

for name in VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY BASE_URL; do
  if [ -n "${!name:-}" ]; then
    printf '%s=present\n' "$name"
  else
    printf '%s=MISSING\n' "$name" >&2
    exit 1
  fi
done
```

Do not source the repository’s historical `.env` if it contains unquoted values, shell metacharacters, or stale credentials. Use the explicit file above or an environment loader that parses dotenv syntax without executing it as shell code.

## 4. Seeded self-hosted Supabase prerequisites

The isolation tests are meaningful only when the database is the same self-hosted Supabase instance used by the test target. Apply the project migrations to a disposable test database, enable the expected RLS policies, and seed two tenants with distinct records. The seed must include at least one owner, staff member, and customer per tenant, plus public tenant slugs used by the cross-tenant spec.

The seed should produce a manifest outside Git containing identifiers only, for example:

```json
{
  "tenantA": { "id": "...", "slug": "acme-studio" },
  "tenantB": { "id": "...", "slug": "northstar-health" },
  "ownerA": "...",
  "staffA": "...",
  "customerA": "...",
  "ownerB": "...",
  "staffB": "...",
  "customerB": "..."
}
```

Do not put passwords, refresh tokens, service-role keys, or personal customer data in the manifest. The anonymous RLS tests should be able to run using only the publishable key. Authenticated role tests require the repository’s approved test-auth mechanism and disposable accounts; do not reuse production accounts.

## 5. Run procedure

Start the application against the same test Supabase project. If the production-style Node artifact is available, prefer it:

```bash
cd /home/ubuntu/quesystem2-full
set -a
. ./.env.e2e.local
set +a
npm run build:node
PORT=8080 npm run start:node > /tmp/que-e2e-server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

curl --fail --silent --show-error "$BASE_URL/api/public/healthz" >/dev/null
```

If the Node artifact is not available, use the Vite server only for diagnosis and label the result non-production:

```bash
set -a
. ./.env.e2e.local
set +a
npm run dev -- --host 127.0.0.1 --port 8080 > /tmp/que-e2e-vite.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
```

Run the database isolation suites with the publishable variables present:

```bash
set -a
. ./.env.e2e.local
set +a

npx playwright test \
  tests/e2e/rls-regression.spec.ts \
  tests/e2e/cross-tenant.spec.ts \
  --project=chromium \
  --reporter=list,json \
  --output=tests/.artifacts/security-isolation
```

Run the full release smoke gate separately:

```bash
BASE_URL=http://127.0.0.1:8080 \
npm run test:e2e:release-smoke
```

The security gate is successful only when the RLS and cross-tenant suites report zero unexpected failures, all expected anonymous writes are rejected, privileged RPCs are inaccessible to anon, tenant A cannot read tenant B’s private data, and the test report contains no environment-configuration failures. A skipped test must be explained and approved; it is not a pass.

## 6. CI secret handling

Configure the following as protected CI variables or equivalent self-hosted runner secrets:

| Variable | Scope | Exposure |
|---|---|---|
| `VITE_SUPABASE_URL` | Test job | Browser-visible test configuration; non-secret URL. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Test job | Browser-visible publishable key; restricted to disposable test project. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server process only | Secret; never included in Playwright environment or browser artifacts. |
| `BASE_URL` | Test job | Non-secret URL for the seeded test target. |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | Runner only, optional | Non-secret local executable path. |

Mask all secret variables, disable shell tracing, and ensure traces, screenshots, videos, JUnit output, and HTML reports do not contain authorization headers, cookies, or service-role values. Rotate the test service-role key if it appears in any artifact.

## 7. Verification status

The new SSRF policy passed its focused test suite: **1 file and 5 tests passed**. TypeScript validation passed after the IPv6 literal fix. The broader RLS/cross-tenant rerun remains pending until the self-hosted Supabase test URL, publishable key, seeded tenants, and disposable authenticated personas are available in the test environment. Do not substitute production Supabase credentials.
