"""Hold a pending Manager scope change while the protected booking command starts."""
import os
from pathlib import Path
import subprocess
import time

if os.environ.get("SECURITY_TEST_TARGET") != "local" or not os.environ.get("DOCKER_HOST", "").startswith("unix://"):
    raise SystemExit("Use the dedicated disposable Supabase project and a local Docker socket.")

# Disposable containers only: the Phase 01 Supabase stack, or the CI
# disposable gate container (QUE_RACE_DB_CONTAINER, set by
# scripts/run-core-merge-disposable.sh). Never a production container.
CONTAINER = os.environ.get(
    "QUE_RACE_DB_CONTAINER",
    os.environ.get("QUE_PHASE01_DB_CONTAINER", "supabase_db_que-phase01-local"),
)
if CONTAINER not in {"supabase_db_que-phase01-local", "supabase_db_que-dec15-proof"} and not (
    "disposable" in CONTAINER and "que" in CONTAINER
):
    raise SystemExit("Unknown disposable database container.")
DB_NAME = os.environ.get("QUE_RACE_DB_NAME", "postgres")
PSQL = ["docker", "exec", "-i", CONTAINER, "psql", "-XqAt", "-U", "postgres",
        "-d", DB_NAME, "-v", "ON_ERROR_STOP=1"]
ACTOR = "be100000-0000-4000-8000-000000000003"
SESSION = "be110000-0000-4000-8000-000000000003"
BOOKING = "be600000-0000-4000-8000-000000000001"
LOCATION = "be300000-0000-4000-8000-000000000002"


def sql(command):
    return subprocess.run([*PSQL, "-c", command], check=True, text=True, capture_output=True).stdout.strip()


if sql(f"SELECT EXISTS(SELECT FROM auth.users WHERE id='{ACTOR}')") != "f":
    raise SystemExit("Use a fresh disposable database.")
fixture = Path(__file__).with_name("manager-booking-lifecycle.local.sql").read_text()
setup = fixture.split("SET LOCAL ROLE authenticated;", 1)[0] + "COMMIT;\n"
subprocess.run(PSQL, input=setup, text=True, check=True)

with subprocess.Popen(PSQL, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as change:
    change.stdin.write(f"""
      BEGIN;
      UPDATE public.company_members SET manager_location_id='{LOCATION}' WHERE user_id='{ACTOR}';
      SELECT 'scope-edit-locked';
    """)
    change.stdin.flush()
    assert change.stdout.readline().strip() == "scope-edit-locked"
    mutation = f"""
      SET application_name='que-manager-scope-race';
      SET statement_timeout='12s';
      SET ROLE authenticated;
      SET request.jwt.claim.sub='{ACTOR}';
      SET request.jwt.claims='{{"role":"authenticated","session_id":"{SESSION}"}}';
      SELECT * FROM public.transition_booking_for_operator(
        '{BOOKING}', 1, 'confirmed', 'be850000-0000-4000-8000-000000000001');
    """
    with subprocess.Popen([*PSQL,"-v","VERBOSITY=verbose","-c",mutation],
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as command:
        blocked = False
        until = time.monotonic() + 6
        while time.monotonic() < until and command.poll() is None:
            if sql("""SELECT EXISTS(SELECT FROM pg_stat_activity
                WHERE application_name='que-manager-scope-race' AND wait_event_type='Lock')""") == "t":
                blocked = True
                break
            time.sleep(0.06)
        change.stdin.write("COMMIT;\n\\q\n")
        change.stdin.flush()
        _, error = command.communicate(timeout=15)
        assert blocked, "The booking command never waited for the membership transaction."
        assert command.returncode != 0 and "42501" in error, error
    assert change.wait(timeout=10) == 0

assert sql(f"SELECT status || ':' || operation_version FROM public.bookings WHERE id='{BOOKING}'") == "pending:1"
assert sql(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{BOOKING}'") == "0"
print("PASS: Manager booking call waited, then denied the changed scope without a write or audit event.")

# A second booking targets the identical protected slot. The company Manager
# can see both branches, so a denial here must come from slot admission.
company_actor = "be100000-0000-4000-8000-000000000004"
company_session = "be110000-0000-4000-8000-000000000004"
other_booking = "be600000-0000-4000-8000-000000000002"
# Both bookings must use the same location as well as the same assignee.
sql(f"UPDATE public.bookings SET location_id='be300000-0000-4000-8000-000000000001' WHERE id='{other_booking}'")
auth = f"""
  SET ROLE authenticated;
  SET request.jwt.claim.sub='{company_actor}';
  SET request.jwt.claims='{{"role":"authenticated","session_id":"{company_session}"}}';
"""
target = sql(auth + f"""
  SELECT public.get_reschedule_offered_slots_for_operator('{BOOKING}', current_date + 5)
    #>> '{{slots,0}}';
""")
assert target, "No target was offered before the race."
with subprocess.Popen(PSQL, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as winner:
    winner.stdin.write(f"""
      BEGIN; {auth}
      SELECT operation_version FROM public.reschedule_booking_for_operator(
        '{BOOKING}', 1, '{target}', 'be850000-0000-4000-8000-000000000002');
    """)
    winner.stdin.flush()
    assert winner.stdout.readline().strip() == "2"
    mutation = f"""
      SET application_name='que-manager-slot-race';
      SET statement_timeout='12s';
      {auth}
      SELECT * FROM public.reschedule_booking_for_operator(
        '{other_booking}', 1, '{target}', 'be850000-0000-4000-8000-000000000003');
    """
    with subprocess.Popen([*PSQL, "-v", "VERBOSITY=verbose", "-c", mutation],
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as loser:
        blocked = False
        until = time.monotonic() + 6
        while time.monotonic() < until and loser.poll() is None:
            if sql("""SELECT EXISTS(SELECT FROM pg_stat_activity
                WHERE application_name='que-manager-slot-race' AND wait_event_type='Lock'
                  AND wait_event='advisory')""") == "t":
                blocked = True
                break
            time.sleep(0.06)
        winner.stdin.write("COMMIT;\n\\q\n")
        winner.stdin.flush()
        _, error = loser.communicate(timeout=15)
        assert blocked, "Second booking did not wait on the shared admission lock."
        assert loser.returncode != 0 and "P0001" in error and "no longer available" in error, error
    assert winner.wait(timeout=10) == 0
assert sql(f"SELECT operation_version FROM public.bookings WHERE id='{other_booking}'") == "1"
assert sql(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{other_booking}'") == "0"
print("PASS: different bookings serialized on the target slot; one move and one refusal.")
