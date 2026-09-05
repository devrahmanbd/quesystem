import {
  mapPageSummary,
  mapPageVersionSummary,
  type PageSummary,
  type PageVersionSummary,
} from "@/lib/content-row-mappers";

/**
 * Pages repository (TODO.md step 50, 2026-09-04).
 *
 * Read boundary for the governed pages system: dashboard reads route through
 * here instead of ad-hoc `from("pages")` selects. Writes stay with the
 * security-definer RPCs (page_lifecycle contract) — this repository is
 * structure and mapping, never a write path.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Supabase = any;

export class PageNotFoundError extends Error {
  constructor() {
    super("Page not found in this workspace");
    this.name = "PageNotFoundError";
  }
}

export const pagesRepository = {
  async findRefById(
    supabase: Supabase,
    pageId: string,
  ): Promise<{ company_id: string; title: string; operation_version: number }> {
    const { data, error } = await supabase
      .from("pages")
      .select("company_id, title, operation_version")
      .eq("id", pageId)
      .single();
    if (error || !data) throw new PageNotFoundError();
    return data;
  },

  async findCompanyRefById(
    supabase: Supabase,
    pageId: string,
  ): Promise<{ company_id: string; slug: string }> {
    const { data, error } = await supabase
      .from("pages")
      .select("company_id, slug")
      .eq("id", pageId)
      .single();
    if (error || !data) throw new PageNotFoundError();
    return data;
  },

  async listByCompany(supabase: Supabase, companyId: string): Promise<PageSummary[]> {
    const { data, error } = await supabase
      .from("pages")
      .select(
        "id, company_id, slug, title, status, parent_id, menu_order, template, trashed_at, updated_at",
      )
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapPageSummary);
  },

  async listVersions(
    supabase: Supabase,
    pageId: string,
    limit = 50,
  ): Promise<PageVersionSummary[]> {
    const { data, error } = await supabase
      .from("page_versions")
      .select("id, version_no, note, is_autosave, created_at")
      .eq("page_id", pageId)
      .order("version_no", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapPageVersionSummary);
  },
};
