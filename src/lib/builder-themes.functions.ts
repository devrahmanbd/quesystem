import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BUILDER_THEMES, getBuilderTheme } from "./builder-themes";

export const listBuilderThemes = createServerFn({ method: "GET" }).handler(async () =>
  BUILDER_THEMES.map((t) => ({
    key: t.key,
    name: t.name,
    industry: t.industry,
    tagline: t.tagline,
  })),
);

export const createBuilderFromTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { themeKey: string; name?: string }) => data)
  .handler(async ({ data, context }) => {
    const theme = getBuilderTheme(data.themeKey);
    if (!theme) throw new Error("Unknown theme");

    // Quota check — match createBuilderDocument
    const { data: roleRow } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "super_admin")
      .maybeSingle();
    let pagesMax = 999;
    if (!roleRow) {
      const { data: sub } = await context.supabase
        .from("subscriptions")
        .select("plan_id")
        .eq("user_id", context.userId)
        .eq("status", "active")
        .maybeSingle();
      const { data: plan } = sub?.plan_id
        ? await context.supabase
            .from("plans")
            .select("builder_pages_max")
            .eq("id", sub.plan_id)
            .maybeSingle()
        : { data: null };
      pagesMax = plan?.builder_pages_max ?? 0;
    }
    const { count } = await context.supabase
      .from("builder_documents")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", context.userId);
    if ((count ?? 0) >= pagesMax) {
      throw new Error(`Builder page quota reached (${pagesMax}). Upgrade your plan to add more.`);
    }

    const tree = theme.build();

    const { data: doc, error } = await context.supabase
      .from("builder_documents")
      .insert({
        owner_id: context.userId,
        name: data.name?.trim() || theme.name,
        kind: "standalone",
      })
      .select("id")
      .single();
    if (error) throw error;

    const { data: version, error: vErr } = await context.supabase
      .from("builder_versions")
      .insert({
        document_id: doc.id,
        version_number: 1,
        tree: tree as any,
        kind: "manual",
        label: `Theme: ${theme.name}`,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (vErr) throw vErr;

    await context.supabase
      .from("builder_documents")
      .update({ current_version_id: version.id })
      .eq("id", doc.id);

    return { id: doc.id, themeKey: theme.key };
  });
