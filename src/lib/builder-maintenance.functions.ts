import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import { type BuilderTree } from "@/cms/blocks/builder-contract";

/**
 * Step 138: Coming-Soon / Maintenance mode system.
 *
 * Provides site-level toggle rendering a dedicated builder page or branded fallback
 * for unauthenticated visitors, with owner/staff bypass token support and honest
 * non-indexed robots headers.
 */

export interface SiteMaintenanceConfig {
  enabled: boolean;
  headline: string;
  message: string;
  documentId: string | null;
  bypassToken: string;
  allowedRoles: string[];
  updatedAt?: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: SiteMaintenanceConfig = {
  enabled: false,
  headline: "We'll be back shortly.",
  message:
    "We're currently performing planned maintenance to improve our services. Please check back soon.",
  documentId: null,
  bypassToken: "preview-bypass",
  allowedRoles: ["owner", "super_admin", "staff"],
};

export function buildDefaultMaintenanceTree(
  companyName: string,
  headline?: string,
  message?: string,
): BuilderTree {
  const finalHeadline = headline || DEFAULT_MAINTENANCE_CONFIG.headline;
  const finalMessage = message || DEFAULT_MAINTENANCE_CONFIG.message;

  return {
    id: "maintenance-root",
    type: "container",
    name: "Maintenance Page Root",
    props: {
      direction: "column",
      align: "center",
      justify: "center",
      gap: "2rem",
      padding: { top: 96, right: 24, bottom: 96, left: 24 },
      style: {
        minHeight: "100vh",
        backgroundColor: "#07111f",
        color: "#edf2f0",
        textAlign: "center",
      },
    },
    children: [
      {
        id: "maintenance-badge",
        type: "badge",
        name: "Status Indicator",
        props: {
          text: "System Update in Progress",
          variant: "outline",
          style: {
            borderColor: "rgba(210, 255, 63, 0.4)",
            color: "#d2ff3f",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            fontSize: "0.75rem",
          },
        },
      },
      {
        id: "maintenance-heading",
        type: "heading",
        name: "Maintenance Headline",
        props: {
          level: 1,
          text: finalHeadline,
          style: {
            fontSize: "clamp(2rem, 5vw, 3.5rem)",
            fontWeight: "700",
            lineHeight: 1.15,
            maxWidth: "700px",
          },
        },
      },
      {
        id: "maintenance-text",
        type: "paragraph",
        name: "Explanation Message",
        props: {
          text: finalMessage,
          style: {
            fontSize: "1.125rem",
            color: "rgba(237, 242, 240, 0.75)",
            maxWidth: "560px",
            lineHeight: 1.6,
          },
        },
      },
      {
        id: "maintenance-footer",
        type: "paragraph",
        name: "Brand Notice",
        props: {
          text: `© ${new Date().getFullYear()} ${companyName} · All rights reserved.`,
          style: {
            fontSize: "0.875rem",
            color: "rgba(237, 242, 240, 0.4)",
            marginTop: "2rem",
          },
        },
      },
    ],
  };
}

export const getMaintenanceConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.edit"],
    });

    const { data: site } = await supabase
      .from("builder_sites")
      .select("id, theme")
      .eq("company_id", data.companyId)
      .maybeSingle();

    const stored = (
      site?.theme as unknown as { maintenance?: Partial<SiteMaintenanceConfig> } | null
    )?.maintenance;

    return {
      enabled: stored?.enabled ?? DEFAULT_MAINTENANCE_CONFIG.enabled,
      headline: stored?.headline ?? DEFAULT_MAINTENANCE_CONFIG.headline,
      message: stored?.message ?? DEFAULT_MAINTENANCE_CONFIG.message,
      documentId: stored?.documentId ?? DEFAULT_MAINTENANCE_CONFIG.documentId,
      bypassToken: stored?.bypassToken ?? DEFAULT_MAINTENANCE_CONFIG.bypassToken,
      allowedRoles: stored?.allowedRoles ?? DEFAULT_MAINTENANCE_CONFIG.allowedRoles,
      updatedAt: stored?.updatedAt,
    };
  });

export const saveMaintenanceConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (d: {
      companyId: string;
      enabled: boolean;
      headline?: string;
      message?: string;
      documentId?: string | null;
      bypassToken?: string;
    }) =>
      z
        .object({
          companyId: z.string().uuid(),
          enabled: z.boolean(),
          headline: z.string().max(200).optional(),
          message: z.string().max(1000).optional(),
          documentId: z.string().uuid().nullable().optional(),
          bypassToken: z.string().min(4).max(100).optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.publish"],
    });

    let { data: site } = await supabase
      .from("builder_sites")
      .select("id, theme")
      .eq("company_id", data.companyId)
      .maybeSingle();

    if (!site) {
      const { data: created, error: crtErr } = await supabase
        .from("builder_sites")
        .insert({
          company_id: data.companyId,
          owner_id: userId,
          name: "Main Site",
          slug: "main",
          is_published: true,
          theme: {},
        })
        .select("id, theme")
        .single();
      if (crtErr) throw crtErr;
      site = created;
    }

    const currentTheme = (site.theme as Record<string, unknown>) ?? {};
    const existingMaint = (currentTheme.maintenance as Partial<SiteMaintenanceConfig>) ?? {};

    const updatedMaint: SiteMaintenanceConfig = {
      enabled: data.enabled,
      headline: data.headline ?? existingMaint.headline ?? DEFAULT_MAINTENANCE_CONFIG.headline,
      message: data.message ?? existingMaint.message ?? DEFAULT_MAINTENANCE_CONFIG.message,
      documentId:
        data.documentId !== undefined ? data.documentId : (existingMaint.documentId ?? null),
      bypassToken:
        data.bypassToken ?? existingMaint.bypassToken ?? DEFAULT_MAINTENANCE_CONFIG.bypassToken,
      allowedRoles: existingMaint.allowedRoles ?? DEFAULT_MAINTENANCE_CONFIG.allowedRoles,
      updatedAt: new Date().toISOString(),
    };

    const nextTheme = {
      ...currentTheme,
      maintenance: updatedMaint,
    };

    const { error: updErr } = await supabase
      .from("builder_sites")
      .update({
        theme: nextTheme,
        updated_at: new Date().toISOString(),
      })
      .eq("id", site.id);

    if (updErr) throw updErr;

    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: "site.maintenance_mode_updated",
      target_type: "builder_site",
      target_id: site.id,
      metadata: {
        company_id: data.companyId,
        enabled: data.enabled,
        document_id: updatedMaint.documentId,
      },
    });

    return {
      ok: true,
      config: updatedMaint,
    };
  });
