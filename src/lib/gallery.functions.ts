import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function myCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

export const listMyGallery = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("gallery_items")
      .select("*")
      .eq("company_id", companyId)
      .order("sort_order");
    if (error) throw error;
    return data ?? [];
  });

const galleryInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().max(120).nullable().optional(),
  caption: z.string().max(500).nullable().optional(),
  image_url: z.string().min(1).max(500),
  sort_order: z.number().int().min(0).default(0),
});

export const upsertMyGalleryItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => galleryInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    // D3 pattern: a supplied id is an update only when the row already
    // exists in this company. Branching on id presence alone sent an
    // insert with a client-generated id down the update path, where
    // .single() on zero rows surfaced an opaque PostgREST error and
    // created nothing.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("gallery_items")
        .select("id")
        .eq("id", data.id)
        .eq("company_id", companyId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    // The client-supplied id never reaches the row: on insert the id is
    // generated server-side; on update the row was proven to exist above.
    const { id, ...fields } = data;
    const row = { ...fields, company_id: companyId };
    const { data: result, error } = existingId
      ? await context.supabase
          .from("gallery_items")
          .update(row)
          .eq("id", existingId)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase.from("gallery_items").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyGalleryItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("gallery_items")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });

/** Keep only the storage paths that belong to the given company. */
export function filterPathsToCompany(paths: readonly string[], companyId: string): string[] {
  return paths.filter((p) => p.startsWith(`${companyId}/`));
}

/** Sign a list of storage paths so the dashboard can preview them. */
export const signMediaPaths = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ paths: z.array(z.string()).max(100) }).parse(data))
  .handler(async ({ data, context }) => {
    if (data.paths.length === 0) return {} as Record<string, string>;
    // Tenant scope: sign only paths inside the caller's own company
    // folder — the same cross-tenant exclusion the media.functions
    // signMediaPaths applies. Other tenants' paths are silently
    // excluded rather than signed on the strength of storage RLS alone.
    const companyId = await myCompanyId(context.supabase, context.userId);
    const ownPaths = filterPathsToCompany(data.paths, companyId);
    if (ownPaths.length === 0) return {} as Record<string, string>;
    const { data: signed, error } = await context.supabase.storage
      .from("media")
      .createSignedUrls(ownPaths, 60 * 60);
    if (error) throw error;
    const out: Record<string, string> = {};
    for (const s of signed ?? []) if (s.path && s.signedUrl) out[s.path] = s.signedUrl;
    return out;
  });
