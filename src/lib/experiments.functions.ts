import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

export const getExperimentMetrics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ days: z.number().int().min(1).max(180).default(30) }).parse(d))
  .handler(async ({ context, data }): Promise<ExperimentRow[]> => {
    await assertAdmin(context);
    const { data: rows, error } = await context.supabase.rpc("get_experiment_metrics", { _days: data.days });
    if (error) throw new Response(error.message, { status: 500 });
    return (rows ?? []) as ExperimentRow[];
  });

export const exportExperimentCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ days: z.number().int().min(1).max(180).default(30) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { data: rows, error } = await context.supabase.rpc("get_experiment_metrics", { _days: data.days });
    if (error) throw new Response(error.message, { status: 500 });
    const header = ["ab_variant", "event_type", "event_id", "page", "n", "visitors", "first_seen", "last_seen"];
    const esc = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [header.join(",")];
    for (const r of (rows ?? []) as ExperimentRow[]) {
      lines.push(header.map((h) => esc((r as any)[h])).join(","));
    }
    return { csv: lines.join("\n"), filename: `experiments-${data.days}d-${new Date().toISOString().slice(0, 10)}.csv` };
  });
