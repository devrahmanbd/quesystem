import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type ExperimentVariant = {
  key: string;
  weight: number;
  copy: Record<string, string>;
};

export type ExperimentRecord = {
  id: string;
  key: string;
  description: string | null;
  enabled: boolean;
  variants: ExperimentVariant[];
  updated_at: string;
};

const VariantSchema = z.object({
  key: z.string().min(1).max(32),
  weight: z.number().min(0).max(100).default(1),
  copy: z.record(z.string(), z.string()),
});

const UpsertSchema = z.object({
  id: z.string().uuid().optional(),
  key: z.string().min(1).max(64),
  description: z.string().max(500).nullable().optional(),
  enabled: z.boolean(),
  variants: z.array(VariantSchema).min(1).max(8),
});

async function assertAdmin(ctx: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

export const listExperiments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }): Promise<ExperimentRecord[]> => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("experiments")
      .select("id,key,description,enabled,variants,updated_at")
      .order("key");
    if (error) throw new Response(error.message, { status: 500 });
    return (data ?? []) as unknown as ExperimentRecord[];
  });

export const upsertExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => UpsertSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const payload = {
      key: data.key,
      description: data.description ?? null,
      enabled: data.enabled,
      variants: data.variants,
    };
    const q = data.id
      ? context.supabase.from("experiments").update(payload).eq("id", data.id).select().single()
      : context.supabase.from("experiments").insert(payload).select().single();
    const { data: row, error } = await q;
    if (error) throw new Response(error.message, { status: 400 });
    return row as unknown as ExperimentRecord;
  });

export const deleteExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("experiments").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 400 });
    return { ok: true };
  });

// Public: fetch a single enabled experiment by key (used by landing page).
export const getActiveExperiment = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ key: z.string().min(1).max(64) }).parse(d))
  .handler(async ({ data }): Promise<ExperimentRecord | null> => {
    const sb = createPublicClient();
    const { data: row } = await sb
      .from("experiments")
      .select("id,key,description,enabled,variants,updated_at")
      .eq("key", data.key)
      .eq("enabled", true)
      .maybeSingle();
    return (row as unknown as ExperimentRecord) ?? null;
  });
