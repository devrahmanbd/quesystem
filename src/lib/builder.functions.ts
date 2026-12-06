import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Json } from "@/integrations/supabase/types";

const EMPTY_TREE = { sections: [] };

export type BuilderQuota = {
  builder_pages_max: number;
  builder_sites_max: number;
  builder_widgets_premium: boolean;
  builder_export_enabled: boolean;
  builder_custom_css: boolean;
};

const FALLBACK_QUOTA: BuilderQuota = {
  builder_pages_max: 0,
  builder_sites_max: 0,
  builder_widgets_premium: false,
  builder_export_enabled: false,
  builder_custom_css: false,
};

async function loadQuota(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<BuilderQuota> {
  // super_admins always unlocked
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (roleRow) {
    return {
      builder_pages_max: 999,
      builder_sites_max: 999,
      builder_widgets_premium: true,
      builder_export_enabled: true,
      builder_custom_css: true,
    };
  }
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id")
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (!sub?.plan_id) return FALLBACK_QUOTA;
  const { data: plan } = await supabase
    .from("plans")
    .select(
      "builder_pages_max, builder_sites_max, builder_widgets_premium, builder_export_enabled, builder_custom_css",
    )
    .eq("id", sub.plan_id)
    .maybeSingle();
  // A null plan limit means "no value set" — fall back to the
  // declared default instead of leaking null into BuilderQuota.
  return {
    ...FALLBACK_QUOTA,
    ...(plan
      ? {
          builder_pages_max: plan.builder_pages_max ?? FALLBACK_QUOTA.builder_pages_max,
          builder_sites_max: plan.builder_sites_max ?? FALLBACK_QUOTA.builder_sites_max,
          builder_widgets_premium:
            plan.builder_widgets_premium ?? FALLBACK_QUOTA.builder_widgets_premium,
          builder_export_enabled:
            plan.builder_export_enabled ?? FALLBACK_QUOTA.builder_export_enabled,
          builder_custom_css: plan.builder_custom_css ?? FALLBACK_QUOTA.builder_custom_css,
        }
      : {}),
  };
}

export const getBuilderQuota = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => loadQuota(context.supabase, context.userId));

export const listBuilderDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("builder_documents")
      .select("id, name, slug, kind, status, site_id, updated_at, thumbnail_url")
      .eq("owner_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  });

export const createBuilderDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (data: { name: string; kind: string; site_id?: string | null; slug?: string | null }) => data,
  )
  .handler(async ({ data, context }) => {
    const quota = await loadQuota(context.supabase, context.userId);
    const { count } = await context.supabase
      .from("builder_documents")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", context.userId);
    if ((count ?? 0) >= quota.builder_pages_max) {
      throw new Error(
        `Builder page quota reached (${quota.builder_pages_max}). Upgrade your plan to add more.`,
      );
    }
    const { data: doc, error } = await context.supabase
      .from("builder_documents")
      .insert({
        owner_id: context.userId,
        name: data.name,
        kind: data.kind,
        slug: data.slug ?? null,
        site_id: data.site_id ?? null,
      })
      .select("id")
      .single();
    if (error) throw error;

    const { data: version, error: vErr } = await context.supabase
      .from("builder_versions")
      .insert({
        document_id: doc.id,
        version_number: 1,
        tree: EMPTY_TREE,
        kind: "manual",
        label: "Initial",
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (vErr) throw vErr;

    await context.supabase
      .from("builder_documents")
      .update({ current_version_id: version.id })
      .eq("id", doc.id);

    return { id: doc.id };
  });

export const getBuilderDocument = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }) => {
    const { data: doc, error } = await context.supabase
      .from("builder_documents")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error) throw error;

    let tree: Json = EMPTY_TREE;
    if (doc.current_version_id) {
      const { data: v } = await context.supabase
        .from("builder_versions")
        .select("tree")
        .eq("id", doc.current_version_id)
        .maybeSingle();
      if (v?.tree) tree = v.tree;
    }
    return { document: doc, tree };
  });

export const saveBuilderDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (data: { id: string; tree: unknown; label?: string; kind?: "auto" | "manual" }) => data,
  )
  .handler(async ({ data, context }) => {
    const { data: doc, error: dErr } = await context.supabase
      .from("builder_documents")
      .select("owner_id")
      .eq("id", data.id)
      .single();
    if (dErr) throw dErr;
    if (doc.owner_id !== context.userId) throw new Error("Forbidden");

    const { data: last } = await context.supabase
      .from("builder_versions")
      .select("version_number")
      .eq("document_id", data.id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextNumber = (last?.version_number ?? 0) + 1;

    const { data: version, error: vErr } = await context.supabase
      .from("builder_versions")
      .insert({
        document_id: data.id,
        version_number: nextNumber,
        tree: data.tree as Json,
        kind: data.kind ?? "manual",
        label: data.label ?? null,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (vErr) throw vErr;

    await context.supabase
      .from("builder_documents")
      .update({ current_version_id: version.id, updated_at: new Date().toISOString() })
      .eq("id", data.id);

    return { version_id: version.id, version_number: nextNumber };
  });

export const publishBuilderDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }) => {
    const { data: doc, error } = await context.supabase
      .from("builder_documents")
      .select("owner_id, current_version_id")
      .eq("id", data.id)
      .single();
    if (error) throw error;
    if (doc.owner_id !== context.userId) throw new Error("Forbidden");
    if (!doc.current_version_id) throw new Error("Nothing to publish");

    await context.supabase
      .from("builder_documents")
      .update({
        status: "published",
        published_version_id: doc.current_version_id,
      })
      .eq("id", data.id);
    return { ok: true };
  });

export const deleteBuilderDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("builder_documents")
      .delete()
      .eq("id", data.id)
      .eq("owner_id", context.userId);
    if (error) throw error;
    return { ok: true };
  });

export const listBuilderSites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("builder_sites")
      .select("id, slug, name, is_published, home_document_id, updated_at")
      .eq("owner_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  });

export const createBuilderSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { name: string; slug: string }) => data)
  .handler(async ({ data, context }) => {
    const quota = await loadQuota(context.supabase, context.userId);
    const { count } = await context.supabase
      .from("builder_sites")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", context.userId);
    if ((count ?? 0) >= quota.builder_sites_max) {
      throw new Error(
        `Builder site quota reached (${quota.builder_sites_max}). Upgrade your plan to add more.`,
      );
    }
    const { data: site, error } = await context.supabase
      .from("builder_sites")
      .insert({
        owner_id: context.userId,
        name: data.name,
        slug: data.slug,
      })
      .select("id")
      .single();
    if (error) throw error;
    return { id: site.id };
  });
