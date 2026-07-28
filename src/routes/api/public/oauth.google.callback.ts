import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/oauth/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) return new Response("Missing code/state", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: row } = await supabaseAdmin
          .from("oauth_state")
          .select("*")
          .eq("state", state)
          .maybeSingle();
        if (!row) return new Response("Invalid state", { status: 400 });
        await supabaseAdmin.from("oauth_state").delete().eq("state", state);

        const { exchangeCode, decodeIdTokenEmail } = await import("@/lib/calendar.server");
        const redirectUri = `${url.origin}/api/public/oauth/google/callback`;
        const tokens = await exchangeCode(code, redirectUri);
        if (!tokens.refresh_token) {
          return new Response(
            "No refresh_token returned. Revoke app access in Google account and try again.",
            { status: 400 },
          );
        }

        // staff → company
        const { data: staff } = await supabaseAdmin
          .from("staff_members")
          .select("company_id")
          .eq("id", row.staff_id)
          .maybeSingle();
        if (!staff) return new Response("Staff not found", { status: 404 });

        await supabaseAdmin.from("staff_calendar_connections").upsert(
          {
            staff_id: row.staff_id,
            company_id: staff.company_id,
            provider: "google",
            google_email: decodeIdTokenEmail(tokens.id_token),
            calendar_id: "primary",
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "staff_id,provider" },
        );

        return new Response(null, {
          status: 302,
          headers: { Location: "/dashboard/calendar?connected=1" },
        });
      },
    },
  },
});
