import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/oauth/microsoft/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) return new Response("missing code/state", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { msftExchangeCode } = await import("@/lib/calendar-msft.server");

        const { data: stateRow } = await supabaseAdmin
          .from("oauth_state")
          .select("*")
          .eq("state", state)
          .maybeSingle();
        if (!stateRow) return new Response("invalid state", { status: 400 });

        const redirectUri = `${url.origin}/api/public/oauth/microsoft/callback`;
        const tok = await msftExchangeCode(code, redirectUri);
        const staffId = (stateRow as { staff_id?: string }).staff_id;
        if (!staffId) return new Response("missing staff", { status: 400 });

        const { data: staffRow } = await supabaseAdmin
          .from("staff_members")
          .select("company_id")
          .eq("id", staffId)
          .maybeSingle();
        if (!staffRow?.company_id) return new Response("staff company missing", { status: 400 });

        await supabaseAdmin.from("staff_calendar_connections").upsert(
          {
            staff_id: staffId,
            company_id: staffRow.company_id,
            provider: "microsoft",
            access_token: tok.access_token,
            refresh_token: tok.refresh_token ?? "",
            token_expires_at: new Date(Date.now() + tok.expires_in * 1000).toISOString(),
            calendar_id: "primary",
            sync_status: "ok",
          },
          { onConflict: "staff_id,provider" },
        );
        await supabaseAdmin.from("oauth_state").delete().eq("state", state);

        return new Response(null, {
          status: 302,
          headers: { Location: "/dashboard/calendar?connected=microsoft" },
        });
      },
    },
  },
});
