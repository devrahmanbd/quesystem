import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createUserClient, requirePublishableConfig } from "@/integrations/supabase/shared-client";

/**
 * Attaches a Supabase client to the server function context.
 * If a valid Bearer token is present, the client acts as the authenticated user.
 * Otherwise it falls back to the anonymous/publishable-key client.
 */
export const attachOptionalSupabaseContext = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const config = requirePublishableConfig();

    const request = getRequest();
    const authHeader = request?.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "") : "";

    const bearer = token && token.split(".").length === 3 ? token : undefined;
    const supabase = createUserClient(bearer, config);

    let userId: string | undefined;
    let claims: Record<string, unknown> | undefined;

    if (token && token.split(".").length === 3) {
      const { data, error } = await supabase.auth.getClaims(token);
      if (!error && data?.claims && data.claims.sub) {
        userId = data.claims.sub;
        claims = data.claims;
      }
    }

    return next({
      context: {
        supabase,
        userId,
        claims,
      },
    });
  },
);
