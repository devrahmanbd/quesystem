-- Phase 2.2 follow-up: the dispatch retry loop in
-- src/lib/reminder-orchestration.ts reads and writes reminders.attempts
-- (attempt counting, exponential backoff, escalation to 'failed' after
-- MAX_SMS_RETRY_ATTEMPTS), but the column never existed — a Phase 15
-- oversight. Without it, PostgREST rejects the retry bookkeeping update,
-- so a failed send retries forever with no error recorded and never
-- escalates to 'failed'. This is the same root cause as the four
-- pre-existing TS2322 errors on the attempts update (the column is absent
-- from the generated types). Staging proof (2026-11-20): two 2.2 email rows
-- failed to send (no SMTP host configured) and stayed pending with NULL
-- error and unchanged scheduled_at after a dispatch attempt.
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
