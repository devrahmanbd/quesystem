import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function myCompany(supabase: SupabaseClient<Database>, userId: string) {
  const { data } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (data) return data.id as string;
  const { data: m } = await supabase
    .from("company_members")
    .select("company_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!m) throw new Error("No company");
  return m.company_id as string;
}

export const listSubscribers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompany(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("newsletter_subscribers")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return { subscribers: data ?? [], companyId };
  });

export const updateSubscriber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["subscribed", "unsubscribed", "pending"]).optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const patch: Database["public"]["Tables"]["newsletter_subscribers"]["Update"] = {};
    if (data.status) {
      patch.status = data.status;
      if (data.status === "unsubscribed") patch.unsubscribed_at = new Date().toISOString();
    }
    if (data.tags) patch.tags = data.tags;
    const { error } = await context.supabase
      .from("newsletter_subscribers")
      .update(patch)
      .eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const deleteSubscriber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("newsletter_subscribers")
      .delete()
      .eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

// PUBLIC: anyone can subscribe (RLS allows anon insert)
export const subscribeToNewsletter = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        companyId: z.string().uuid(),
        email: z.string().trim().toLowerCase().email().max(255),
        name: z.string().trim().max(120).optional(),
        source: z.string().trim().max(60).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const sb = createPublicClient();
    const { error } = await sb.from("newsletter_subscribers").insert({
      company_id: data.companyId,
      email: data.email,
      name: data.name ?? null,
      source: data.source ?? "website",
      status: "subscribed",
      confirmed_at: new Date().toISOString(),
    });
    // unique-violation is success-shaped (already subscribed)
    if (error && !/duplicate key|unique/i.test(error.message)) throw error;
    return { ok: true };
  });
