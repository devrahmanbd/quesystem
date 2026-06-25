import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const TagSchema = z.object({
  tag: z.string().min(1).max(64).regex(/^[a-zA-Z0-9._\-+/]+$/, "invalid tag"),
});

// Super-admin enqueues a release tag. A host-side daemon (scripts/deploy-worker.sh)
// claims the row and runs scripts/update.sh atomically. The Worker never shells out.
export const enqueueUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => TagSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: isSuper } = await context.supabase
      .rpc("has_role", { _user_id: context.userId, _role: "super_admin" });
    if (!isSuper) throw new Error("Forbidden");

    const sb = context.supabase as any;
    const { data: row, error } = await sb
      .from("system_updates")
      .insert({ target_tag: data.tag, requested_by: context.userId })
      .select("id, target_tag, status, created_at")
      .single();
    if (error) throw error;
    return row;
  });

export const listUpdates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isSuper } = await context.supabase
      .rpc("has_role", { _user_id: context.userId, _role: "super_admin" });
    if (!isSuper) throw new Error("Forbidden");
    const sb = context.supabase as any;
    const { data, error } = await sb
      .from("system_updates")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data as Array<Record<string, any>>;
  });

export const enqueueRollback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ tag: z.string().min(1).max(64).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isSuper } = await context.supabase
      .rpc("has_role", { _user_id: context.userId, _role: "super_admin" });
    if (!isSuper) throw new Error("Forbidden");
    const sb = context.supabase as any;
    const { data: row, error } = await sb
      .from("system_updates")
      .insert({
        target_tag: `__rollback__:${data.tag ?? ""}`,
        requested_by: context.userId,
      })
      .select("*").single();
    if (error) throw error;
    return row;
  });
