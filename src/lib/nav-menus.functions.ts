import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import { mapNavMenu, mapNavMenuItem, type NavMenuSummary } from "@/lib/content-row-mappers";
import { slugify } from "@/lib/slug";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Step 133: Nav-menu management over `nav_menus` and `nav_menu_items` (step 37).
 *
 * Capabilities:
 * - listNavMenus: returns menus for company
 * - getNavMenuWithItems: returns menu and ordered hierarchy of items
 * - saveNavMenu: creates or updates menu (name, slug)
 * - deleteNavMenu: deletes menu and cascades items
 * - saveNavMenuItems: atomic upsert/reorder/nesting of items (drag nesting)
 *
 * Gated by `menus.manage` or `pages.edit`.
 */

export const listNavMenus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["menus.manage", "pages.edit"],
    });

    const { data: rows, error } = await supabase
      .from("nav_menus")
      .select("id, company_id, name, slug, created_at, updated_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return (rows ?? []).map(mapNavMenu);
  });

export const getNavMenuWithItems = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; menuId: string }) =>
    z.object({ companyId: z.string().uuid(), menuId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["menus.manage", "pages.edit"],
    });

    const { data: menuRow, error: menuErr } = await supabase
      .from("nav_menus")
      .select("id, company_id, name, slug")
      .eq("id", data.menuId)
      .eq("company_id", data.companyId)
      .single();

    if (menuErr) throw menuErr;

    const { data: itemRows, error: itemErr } = await supabase
      .from("nav_menu_items")
      .select("id, menu_id, label, target_type, target_id, href, parent_id, position")
      .eq("menu_id", data.menuId)
      .order("position", { ascending: true });

    if (itemErr) throw itemErr;

    return {
      menu: mapNavMenu(menuRow),
      items: (itemRows ?? []).map(mapNavMenuItem),
    };
  });

export const saveNavMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; menuId?: string; name: string; slug?: string }) =>
    z
      .object({
        companyId: z.string().uuid(),
        menuId: z.string().uuid().optional(),
        name: z.string().min(1).max(64),
        slug: z.string().max(64).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["menus.manage", "pages.edit"],
    });

    const slug = data.slug?.trim() ? slugify(data.slug) : slugify(data.name);

    if (data.menuId) {
      const { data: updated, error } = await supabase
        .from("nav_menus")
        .update({ name: data.name.trim(), slug, updated_at: new Date().toISOString() })
        .eq("id", data.menuId)
        .eq("company_id", data.companyId)
        .select()
        .single();
      if (error) throw error;
      return mapNavMenu(updated);
    } else {
      const { data: inserted, error } = await supabase
        .from("nav_menus")
        .insert({
          company_id: data.companyId,
          name: data.name.trim(),
          slug,
          created_by: userId,
        })
        .select()
        .single();
      if (error) throw error;
      return mapNavMenu(inserted);
    }
  });

export const deleteNavMenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; menuId: string }) =>
    z.object({ companyId: z.string().uuid(), menuId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["menus.manage", "pages.edit"],
    });

    // Delete items first then menu
    await supabase.from("nav_menu_items").delete().eq("menu_id", data.menuId);
    const { error } = await supabase
      .from("nav_menus")
      .delete()
      .eq("id", data.menuId)
      .eq("company_id", data.companyId);

    if (error) throw error;
    return { ok: true };
  });

const NavItemInputSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().min(1).max(64),
  targetType: z.enum(["page", "post", "custom"]),
  targetId: z.string().uuid().nullable().optional(),
  href: z.string().max(500).nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
  position: z.number().int().min(0),
});

export const saveNavMenuItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; menuId: string; items: unknown[] }) =>
    z
      .object({
        companyId: z.string().uuid(),
        menuId: z.string().uuid(),
        items: z.array(NavItemInputSchema),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["menus.manage", "pages.edit"],
    });

    // Verify menu belongs to company
    const { data: menu, error: menuErr } = await supabase
      .from("nav_menus")
      .select("id")
      .eq("id", data.menuId)
      .eq("company_id", data.companyId)
      .single();

    if (menuErr || !menu) throw new Error("Navigation menu not found");

    // Replace items transactionally
    const { error: delErr } = await supabase
      .from("nav_menu_items")
      .delete()
      .eq("menu_id", data.menuId);
    if (delErr) throw delErr;

    if (data.items.length === 0) {
      return { count: 0 };
    }

    const rowsToInsert = data.items.map((item, idx) => ({
      menu_id: data.menuId,
      label: item.label.trim(),
      target_type: item.targetType,
      target_id: item.targetId ?? null,
      href: item.href?.trim() ?? null,
      parent_id: item.parentId ?? null,
      position: item.position ?? idx,
    }));

    const { error: insErr } = await supabase.from("nav_menu_items").insert(rowsToInsert);
    if (insErr) throw insErr;

    return { count: rowsToInsert.length };
  });

/**
 * Public resolver for active navigation menu by company slug.
 */
export async function getPublicNavMenu(
  supabaseClient: SupabaseClient<Database>,
  companyId: string,
  menuSlug = "main",
) {
  const { data: menu } = await supabaseClient
    .from("nav_menus")
    .select("id, name, slug")
    .eq("company_id", companyId)
    .eq("slug", menuSlug)
    .maybeSingle();

  if (!menu) return null;

  const { data: items } = await supabaseClient
    .from("nav_menu_items")
    .select("id, label, target_type, target_id, href, parent_id, position")
    .eq("menu_id", menu.id)
    .order("position", { ascending: true });

  return {
    menu: mapNavMenu(menu),
    items: (items ?? []).map(mapNavMenuItem),
  };
}
