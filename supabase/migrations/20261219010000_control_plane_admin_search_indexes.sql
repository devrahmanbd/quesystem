-- QUE Platform Control Plane (Wave 2): admin search indexes.
--
-- The control plane's activity/security/error browsers filter and page
-- by date, tenant/company, actor/user, category/action, severity and
-- correlation. Existing indexes cover only platform_errors(occurred_at),
-- platform_errors(level), support_tickets(status, created_at) and
-- subscriptions(company_id). These are strictly additive read-path
-- indexes; IF NOT EXISTS keeps re-apply safe. No behaviour change.
--
-- audit_log has no company_id column (metadata convention), so tenant
-- search uses an expression index on metadata->>'company_id'.

CREATE INDEX IF NOT EXISTS audit_log_created_at_idx
  ON public.audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_created_idx
  ON public.audit_log (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_action_created_idx
  ON public.audit_log (action, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_target_created_idx
  ON public.audit_log (target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_company_created_idx
  ON public.audit_log ((metadata ->> 'company_id'), created_at DESC);

CREATE INDEX IF NOT EXISTS security_events_created_at_idx
  ON public.security_events (created_at DESC);
CREATE INDEX IF NOT EXISTS security_events_tenant_created_idx
  ON public.security_events (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS security_events_severity_created_idx
  ON public.security_events (severity, created_at DESC);
CREATE INDEX IF NOT EXISTS security_events_event_created_idx
  ON public.security_events (event, created_at DESC);
CREATE INDEX IF NOT EXISTS security_events_actor_created_idx
  ON public.security_events (actor, created_at DESC);
CREATE INDEX IF NOT EXISTS security_events_correlation_idx
  ON public.security_events (correlation)
  WHERE correlation IS NOT NULL;

CREATE INDEX IF NOT EXISTS platform_errors_company_occurred_idx
  ON public.platform_errors (company_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS platform_errors_user_occurred_idx
  ON public.platform_errors (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS platform_errors_level_occurred_idx
  ON public.platform_errors (level, occurred_at DESC);
CREATE INDEX IF NOT EXISTS platform_errors_source_occurred_idx
  ON public.platform_errors (source, occurred_at DESC);

CREATE INDEX IF NOT EXISTS companies_created_at_idx
  ON public.companies (created_at DESC);
CREATE INDEX IF NOT EXISTS subscriptions_status_created_idx
  ON public.subscriptions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS subscriptions_plan_idx
  ON public.subscriptions (plan_id);
