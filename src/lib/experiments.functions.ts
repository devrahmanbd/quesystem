import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type ExperimentRow = {
  ab_variant: string;
  event_type: string;
  event_id: string;
  page: string;
  n: number;
  visitors: number;
  first_seen: string;
  last_seen: string;
};

async function assertAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

const FilterSchema = z.object({
  days: z.number().int().min(1).max(180).default(30),
  variants: z.array(z.string()).optional(),
  event_types: z.array(z.string()).optional(),
  page: z.string().optional(),
});
type Filter = z.infer<typeof FilterSchema>;

function applyFilters(rows: ExperimentRow[], f: Filter): ExperimentRow[] {
  return rows.filter((r) => {
    if (f.variants?.length && !f.variants.includes(r.ab_variant)) return false;
    if (f.event_types?.length && !f.event_types.includes(r.event_type)) return false;
    if (f.page && !(r.page || "").toLowerCase().includes(f.page.toLowerCase())) return false;
    return true;
  });
}

export const getExperimentMetrics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => FilterSchema.parse(d))
  .handler(async ({ context, data }): Promise<ExperimentRow[]> => {
    await assertAdmin(context);
    const { data: rows, error } = await context.supabase.rpc("get_experiment_metrics", {
      _days: data.days,
    });
    if (error) throw new Response(error.message, { status: 500 });
    return applyFilters((rows ?? []) as ExperimentRow[], data);
  });

export const exportExperimentCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => FilterSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { data: rows, error } = await context.supabase.rpc("get_experiment_metrics", {
      _days: data.days,
    });
    if (error) throw new Response(error.message, { status: 500 });
    const filtered = applyFilters((rows ?? []) as ExperimentRow[], data);
    const header: Array<keyof ExperimentRow> = [
      "ab_variant",
      "event_type",
      "event_id",
      "page",
      "n",
      "visitors",
      "first_seen",
      "last_seen",
    ];
    const esc = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [header.join(",")];
    for (const r of filtered) lines.push(header.map((h) => esc(r[h])).join(","));
    const tag = [
      `${data.days}d`,
      data.variants?.length ? `v-${data.variants.join("+")}` : null,
      data.event_types?.length ? `e-${data.event_types.join("+")}` : null,
      data.page ? `p-${data.page.replace(/[^a-z0-9]+/gi, "_")}` : null,
    ]
      .filter(Boolean)
      .join("_");
    return {
      csv: lines.join("\n"),
      filename: `experiments-${tag}-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  });
