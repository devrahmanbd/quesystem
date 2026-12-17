-- Workspace reliability hotfix (2026-12-17): identity lookup indexes.
-- getMyWorkspaceAccess / getMyPermissions resolve the caller by
-- companies.owner_id, company_members.user_id and staff_members.user_id on
-- every workspace load; none of the three had an index. Tables are small
-- today, but these are the hottest identity paths in the product and the
-- indexes are strictly additive. IF NOT EXISTS keeps re-apply safe.
CREATE INDEX IF NOT EXISTS companies_owner_id_idx
  ON public.companies (owner_id);
CREATE INDEX IF NOT EXISTS company_members_user_id_idx
  ON public.company_members (user_id);
CREATE INDEX IF NOT EXISTS staff_members_user_id_idx
  ON public.staff_members (user_id);
