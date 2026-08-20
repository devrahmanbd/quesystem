# Screenshot diagnosis + fix round 2

## Findings
The user's screenshot came from https://que.qubickle.com (production, OLD build).
1. "Your workspace is not ready yet" is WorkspaceAccessEmpty — correct for a fresh user with no company.
2. "STATUS UNAVAILABLE / Something went wrong while loading workspace..." was the transient persona-check failure during the earlier redis outage (breaker_open, self-heals in 30s). Not a code bug.
3. Clipped rail = hydration crash #418 symptom on the old build, already fixed (b02c699 + 33228a4).

## Fix round 2 (fresh-user onboarding gap — real bug)
A fresh user who creates a company via Onboarding never got the `owner` role in user_roles (createMyCompany didn't grant it), so the workspace shell kept showing the dead-end card.
- src/lib/companies.functions.ts: createMyCompany now upserts the `owner` role via the service-role client after company creation (non-fatal, logged).
- src/hooks/use-roles.ts: derivation fallback — if user_roles empty, companies.owner_id → owner, company_members → staff. Bootstrap-window UX only; server functions keep authoritative checks.

## State
- Build: done, chunks patched, server restarted via .user_env (real keys), root 200, smoke OK (3 known pre-existing failures).
- Preview: https://4321-iagswazhfbpjmtn8bzf9e-140f6094.us3.manus.computer
- Test user created via Supabase API: role-test-2026-a@example.com (unconfirmed — confirmation_sent_at). Cannot log in without confirmed email. Admin API disabled/403 on this self-hosted instance, so cannot auto-confirm.
- NEXT: commit + push (add src/lib/companies.functions.ts src/hooks/use-roles.ts). Verify visually with user's browser takeover if needed.
