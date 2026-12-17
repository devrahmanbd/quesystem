-- Legacy QUE authenticator retirement + reminder SMS default fix.
--
-- The custom legacy factor never gated sign-in; enrollment/verification
-- were disabled in code and native GoTrue TOTP MFA (auth.mfa_factors,
-- AAL2) is the only factor. Production census 2026-12-18: mfa_secrets
-- 0 rows, recovery_codes 0 rows. This migration refuses to run if any
-- legacy row exists, then drops the three service-role RPCs and both
-- tables. Native GoTrue MFA is untouched.
--
-- reminder_sms_enabled defaulted true (20260816100000) while SMS is OFF
-- for beta v1 (beta v2 channel): set existing companies false and make
-- false the default so no company silently opts into SMS reminders.

DO $$
BEGIN
  IF to_regclass('public.mfa_secrets') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.mfa_secrets) THEN
    RAISE EXCEPTION 'legacy_mfa_retirement_blocked: mfa_secrets is not empty';
  END IF;
  IF to_regclass('public.recovery_codes') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.recovery_codes) THEN
    RAISE EXCEPTION 'legacy_mfa_retirement_blocked: recovery_codes is not empty';
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.apply_account_totp_step(uuid, uuid, bigint, text);
DROP FUNCTION IF EXISTS public.consume_account_recovery_code(uuid, text);
DROP FUNCTION IF EXISTS public.replace_pending_account_mfa(uuid, text, text[]);

DROP TABLE IF EXISTS public.recovery_codes;
DROP TABLE IF EXISTS public.mfa_secrets;

ALTER TABLE public.companies
  ALTER COLUMN reminder_sms_enabled SET DEFAULT false;

UPDATE public.companies
   SET reminder_sms_enabled = false
 WHERE reminder_sms_enabled IS DISTINCT FROM false;
