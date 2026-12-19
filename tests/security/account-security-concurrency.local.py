"""Two-session contract checks on a dedicated local PostgreSQL fixture database."""
import os
from pathlib import Path
import subprocess
import time

if os.getenv("SECURITY_TEST_TARGET") != "local":
    raise SystemExit("Set SECURITY_TEST_TARGET=local for the disposable account_security database.")

HERE = Path(__file__).resolve().parent
# Connection: loopback/socket only. Defaults preserve the original
# dedicated-fixture setup; the CI disposable gate overrides via PG*
# (scripts/run-core-merge-disposable.sh).
_host = os.getenv("PGHOST", "/tmp")
if _host not in {"/tmp", "127.0.0.1", "localhost", "::1"}:
    raise SystemExit("PGHOST must be a local socket or loopback for the disposable database.")
PSQL = [
    "psql", "-XqAt", "-h", _host,
    "-p", os.getenv("PGPORT", os.getenv("ACCOUNT_SECURITY_LOCAL_PORT", "55441")),
    "-U", os.getenv("PGUSER", "postgres"),
    "-d", os.getenv("PGDATABASE", "account_security"),
    "-v", "ON_ERROR_STOP=1",
]
USER = "a3100000-0000-4000-8000-000000000002"
SESSION = "a3300000-0000-4000-8000-000000000001"


def read(sql):
    return subprocess.run([*PSQL, "-c", sql], check=True, text=True, capture_output=True).stdout.strip()


def assert_single_winner(label, role, setup, command):
    with subprocess.Popen(PSQL, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as first:
        first.stdin.write(f"BEGIN; SET LOCAL statement_timeout='10s'; SET LOCAL ROLE {role}; {setup} {command}\n")
        first.stdin.flush()
        assert first.stdout.readline().strip() == "t", label

        second_sql = f"""SET application_name='que-account-contract-second';
            SET statement_timeout='10s'; SET ROLE {role}; {setup} {command}"""
        with subprocess.Popen([*PSQL, "-c", second_sql], stdout=subprocess.PIPE, text=True) as second:
            blocked = False
            deadline = time.monotonic() + 5
            while time.monotonic() < deadline:
                if read("""SELECT EXISTS (
                    SELECT 1 FROM pg_stat_activity
                    WHERE application_name='que-account-contract-second' AND wait_event_type='Lock'
                );""") == "t":
                    blocked = True
                    break
                time.sleep(0.05)
            first.stdin.write("COMMIT;\n\\q\n")
            first.stdin.flush()
            output, _ = second.communicate(timeout=10)
            assert blocked and second.returncode == 0 and output.strip() == "f", label
        assert first.wait(timeout=10) == 0, label
    print(f"PASS {label}: second transaction waited and was denied")


assert read("SELECT count(*) FROM public.companies WHERE slug='account-security-fixture'") == "0",     "Use a fresh disposable database."
subprocess.run([*PSQL, "-1", "-f", str(HERE / "account-security-fixtures.local.sql")], check=True)
assert read("SELECT to_regclass('public.mfa_secrets') IS NULL AND to_regclass('public.recovery_codes') IS NULL") == "t", "Legacy MFA tables still exist"

assert_single_winner(
    "same invitation", "authenticated",
    f"""SET request.jwt.claim.sub='{USER}';
        SET request.jwt.claims='{{"session_id":"{SESSION}"}}';""",
    "SELECT public.accept_account_invitation(repeat('a',64));",
)
assert read(f"SELECT count(*) FROM public.company_members WHERE user_id='{USER}'") == "1"
assert read("SELECT consumed FROM public.invite_tokens WHERE token_hash=repeat('a',64)") == "t"
