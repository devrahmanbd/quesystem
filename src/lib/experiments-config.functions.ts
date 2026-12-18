import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";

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

export const listExperiments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }): Promise<ExperimentRecord[]> => {
    await assertSuperAdmin(context);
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
    await assertSuperAdmin(context);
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
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "experiment.upsert",
      targetType: "experiment",
      targetId: (row as unknown as ExperimentRecord).id,
      metadata: { key: data.key, enabled: data.enabled },
    });
    return row as unknown as ExperimentRecord;
  });

export const deleteExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const { error } = await context.supabase.from("experiments").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 400 });
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "experiment.delete",
      targetType: "experiment",
      targetId: data.id,
    });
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
