import { createServerFn } from "@tanstack/react-start";
import {
  createPublicClient,
  resolvePublishableConfig,
} from "@/integrations/supabase/shared-client";
import type { Json } from "@/integrations/supabase/types";

export type MarketingPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_cents: number;
  currency: string;
  billing_interval: string;
  highlight: boolean;
  sort_order: number;
  features: string[];
};

export type MarketingSocial = {
  twitter: string | null;
  linkedin: string | null;
  github: string | null;
  instagram: string | null;
  youtube: string | null;
  email: string | null;
};

export type MarketingTrustLogo = { name: string; url?: string | null };

export type MarketingConfig = {
  plans: MarketingPlan[];
  social: MarketingSocial;
  trustLogos: MarketingTrustLogo[];
};

const FALLBACK: MarketingConfig = {
  plans: [],
  social: {
    twitter: null,
    linkedin: null,
    github: null,
    instagram: null,
    youtube: null,
    email: null,
  },
  trustLogos: [],
};

interface PlanFeatureRow {
  features?: Json | null;
  max_bookings_per_month?: number | null;
  max_staff?: number | null;
  max_locations?: number | null;
  allow_custom_domain?: boolean | null;
  allow_white_label?: boolean | null;
  allow_remove_branding?: boolean | null;
  allow_priority_support?: boolean | null;
}

function deriveFeatures(row: PlanFeatureRow): string[] {
  // Convention: features.display = ["..."] when admin curated copy
  const f = row.features;
  if (
    f &&
    typeof f === "object" &&
    !Array.isArray(f) &&
    Array.isArray(f.display) &&
    f.display.every((x) => typeof x === "string")
  ) {
    return f.display as string[];
  }
  // Otherwise auto-derive a short bullet list from quota columns.
  const out: string[] = [];
  out.push(
    row.max_bookings_per_month == null
      ? "Unlimited bookings"
      : `${row.max_bookings_per_month.toLocaleString()} bookings / month`,
  );
  out.push(row.max_staff == null ? "Unlimited staff" : `${row.max_staff} staff seats`);
  if (row.max_locations != null) out.push(`${row.max_locations} location(s)`);
  if (row.allow_custom_domain) out.push("Custom domain");
  if (row.allow_white_label) out.push("White-label branding");
  if (row.allow_remove_branding) out.push("Remove Que branding");
  if (row.allow_priority_support) out.push("Priority support");
  if (f && typeof f === "object" && !Array.isArray(f)) {
    if (f.sso) out.push("SSO");
    if (f.ai) out.push("AI assistance");
    if (f.page_builder) out.push("Page builder");
  }
  return out.slice(0, 8);
}

export const getMarketingConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<MarketingConfig> => {
    try {
      const config = resolvePublishableConfig();
      if (!config) return FALLBACK;
      const sb = createPublicClient(config);

      // Plans table has a public SELECT policy.
      const { data: planRows } = await sb
        .from("plans")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      const plans: MarketingPlan[] = (planRows ?? []).map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description ?? null,
        price_cents: p.price_cents ?? 0,
        currency: p.currency ?? "usd",
        billing_interval: p.billing_interval ?? "month",
        highlight: !!p.highlight,
        sort_order: p.sort_order ?? 0,
        features: deriveFeatures(p),
      }));

      // platform_settings is admin-only via RLS, so read non-secret marketing keys with admin client.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const KEYS = [
        "SOCIAL_TWITTER_URL",
        "SOCIAL_LINKEDIN_URL",
        "SOCIAL_GITHUB_URL",
        "SOCIAL_INSTAGRAM_URL",
        "SOCIAL_YOUTUBE_URL",
        "MARKETING_CONTACT_EMAIL",
        "MARKETING_TRUST_LOGOS",
      ];
      const { data: settings } = await supabaseAdmin
        .from("platform_settings")
        .select("key, value, is_secret")
        .in("key", KEYS)
        .eq("is_secret", false);
      const map = new Map<string, string>();
      for (const r of settings ?? []) map.set(r.key as string, (r.value as string) ?? "");
      const clean = (k: string) => {
        const v = (map.get(k) || "").trim();
        return v.length ? v : null;
      };
      const social: MarketingSocial = {
        twitter: clean("SOCIAL_TWITTER_URL"),
        linkedin: clean("SOCIAL_LINKEDIN_URL"),
        github: clean("SOCIAL_GITHUB_URL"),
        instagram: clean("SOCIAL_INSTAGRAM_URL"),
        youtube: clean("SOCIAL_YOUTUBE_URL"),
        email: clean("MARKETING_CONTACT_EMAIL"),
      };
      let trustLogos: MarketingTrustLogo[] = [];
      const raw = clean("MARKETING_TRUST_LOGOS");
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            trustLogos = parsed
              .map((x) =>
                x && typeof x.name === "string" ? { name: x.name, url: x.url ?? null } : null,
              )
              .filter(Boolean) as MarketingTrustLogo[];
          }
        } catch {
          /* ignore malformed JSON */
        }
      }
      return { plans, social, trustLogos };
    } catch (err) {
      console.error("[marketing-config] falling back to static config:", err);
      return FALLBACK;
    }
  },
);

export function formatPlanPrice(plan: MarketingPlan): { display: string; per: string | null } {
  if (plan.price_cents <= 0) return { display: "Free", per: null };
  const amount = plan.price_cents / 100;
  const display = amount % 1 === 0 ? `$${amount.toFixed(0)}` : `$${amount.toFixed(2)}`;
  const per = plan.billing_interval === "year" ? "/yr" : "/mo";
  return { display, per };
}
