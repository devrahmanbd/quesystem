import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type Hotspot = {
  query_hash: string;
  query_preview: string;
  calls: number;
  total_ms: number;
  mean_ms: number;
  max_ms: number;
  per_call_ms: number;
  row_count: number;
  cache_hits: number;
  disk_reads: number;
};

export const listDbHotspots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(25) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    // RPCs added via raw SQL migration; cast to bypass generated typings.
    const rpc = context.supabase.rpc as unknown as (
      fn: string,
      args?: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
    const { data: rows, error } = await rpc("get_db_hotspots", { _limit: data.limit });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Hotspot[];
  });

export const resetDbHotspots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const rpc = context.supabase.rpc as unknown as (
      fn: string,
    ) => Promise<{ error: { message: string } | null }>;
    const { error } = await rpc("reset_db_hotspots");
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
