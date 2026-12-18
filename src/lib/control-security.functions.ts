/**
 * QUE Platform Control Plane — Wave 4 Security & Access.
 *
 * Consolidates the security-ops fragments into one posture read:
 * critical security events, AAL/MFA posture for super admins,
 * allowlist (read-only, code-defined), permission/role overview,
 * erasure queue status. Session revocation reuses the existing
 * adminRevokeUserSessions endpoint from the panel. Dead /admin/*
 * pages are dispositioned in the route layer (redirect to /root tabs);
 * /admin/permissions stays live.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import {
  assertSuperAdmin,
  SUPER_ADMIN_EMAIL_ALLOWLIST,
} from "@/lib/control-plane/super-admin.server";
import { measureSection, unwrap } from "@/lib/control-plane/wave3-shared";
import { securitySeverityLabel } from "@/lib/control-plane/wave4-shared";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const getSecurityPosture = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const since7d = new Date(Date.now() - 7 * 86_400_000).toISOString();

    const criticalEvents = await measureSection("Critical security events", async () => {
      const rows = unwrap(
        await db
          .from("security_events")
          .select("id, tenant_id, event, severity, correlation, created_at")
          .gte("severity", 3)
          .order("created_at", { ascending: false })
          .limit(50),
      );
      const count7d = await db
        .from("security_events")
        .select("id", { count: "exact", head: true })
        .gte("severity", 4)
        .gte("created_at", since7d);
      if (count7d.error) throw count7d.error;
      return {
        critical7d: count7d.count ?? 0,
        recent: rows.map((r) => ({ ...r, severityLabel: securitySeverityLabel(r.severity) })),
      };
    });

    const mfaPosture = await measureSection("Super-admin MFA posture", async () => {
      const roleRows = unwrap(
        await db.from("user_roles").select("user_id, role").eq("role", "super_admin"),
      );
      const admins = [];
      for (const r of roleRows) {
        const { data, error } = await db.auth.admin.getUserById(r.user_id);
        if (error || !data?.user) {
          admins.push({
            userId: r.user_id,
            email: null,
            allowlisted: false,
            mfaFactorCount: null,
            lastSignInAt: null,
            detail: "Auth user could not be read; posture unknown, not assumed.",
          });
          continue;
        }
        const u = data.user as unknown as {
          email?: string | null;
          last_sign_in_at?: string | null;
          factors?: { status?: string }[] | null;
        };
        admins.push({
          userId: r.user_id,
          email: u.email ?? null,
          allowlisted: !!u.email && SUPER_ADMIN_EMAIL_ALLOWLIST.has(u.email.toLowerCase()),
          mfaFactorCount: Array.isArray(u.factors)
            ? u.factors.filter((f) => f.status === "verified").length
            : null,
          lastSignInAt: u.last_sign_in_at ?? null,
          detail: null,
        });
      }
      return admins;
    });

    const roleOverview = await measureSection("Permission & role overview", async () => {
      const [permissions, rolePermissions, userRoles] = await Promise.all([
        db.from("permissions").select("key, category", { count: "exact" }).limit(1000),
        db.from("role_permissions").select("role, permission_key").limit(5000),
        db.from("user_roles").select("role").limit(10000),
      ]);
      if (permissions.error) throw permissions.error;
      if (rolePermissions.error) throw rolePermissions.error;
      if (userRoles.error) throw userRoles.error;
      const byRole = new Map<string, number>();
      for (const r of rolePermissions.data ?? []) byRole.set(r.role, (byRole.get(r.role) ?? 0) + 1);
      const usersByRole = new Map<string, number>();
      for (const r of userRoles.data ?? [])
        usersByRole.set(r.role, (usersByRole.get(r.role) ?? 0) + 1);
      return {
        permissionCount: permissions.count ?? (permissions.data ?? []).length,
        grantsByRole: [...byRole.entries()].map(([role, grants]) => ({ role, grants })),
        usersByRole: [...usersByRole.entries()].map(([role, users]) => ({ role, users })),
      };
    });

    const erasureQueue = await measureSection("Erasure queue", async () => {
      const rows = unwrap(
        await db
          .from("erasure_requests")
          .select("id, tenant_id, request_type, status, requested_at, completed_at")
          .order("requested_at", { ascending: false })
          .limit(50),
      );
      const byStatus = new Map<string, number>();
      for (const r of rows) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
      return {
        byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
        recent: rows.slice(0, 20),
      };
    });

    const abuse = await measureSection("Abuse & blocklists", async () => {
      const open = await db
        .from("abuse_reports")
        .select("id", { count: "exact", head: true })
        .eq("status", "open");
      if (open.error) throw open.error;
      const blocked = await db
        .from("tenant_blocklists")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since7d);
      if (blocked.error) throw blocked.error;
      return { openAbuseReports: open.count ?? 0, blocklistEntries7d: blocked.count ?? 0 };
    });

    return {
      criticalEvents,
      mfaPosture,
      roleOverview,
      erasureQueue,
      abuse,
      allowlist: {
        emails: [...SUPER_ADMIN_EMAIL_ALLOWLIST],
        note: "Code-defined (super-admin.server.ts), read-only here. Changing it is a reviewed code change, never a DB edit. Role + allowlist + AAL2 are all required.",
      },
      aalNote:
        "Every control-plane function requires auth + active session + AAL2 middleware and assertSuperAdmin (role + allowlist). checkIsAdmin is the only AAL1-reachable probe.",
    };
  });
