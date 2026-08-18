import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { listEmbedAllowlist, addEmbedOrigin, removeEmbedOrigin, getEmbedAnalytics } from "../../lib/admin.embed.functions";
import { requireCompanyAccess } from "../../lib/company-access";

export const Route = createFileRoute("/_authenticated/admin/embed")({
  component: AdminEmbedPage,
});

function AdminEmbedPage() {
  const [activeTab, setActiveTab] = useState<"allowlist" | "analytics" | "docs">("allowlist");
  const [newOrigin, setNewOrigin] = useState("");
  const [companySlug, setCompanySlug] = useState("");
  const [error, setError] = useState<string | null>(null);

  const listFn = useServerFn(listEmbedAllowlist);
  const addFn = useServerFn(addEmbedOrigin);
  const removeFn = useServerFn(removeEmbedOrigin);
  const analyticsFn = useServerFn(getEmbedAnalytics);

  const handleAddOrigin = async () => {
    setError(null);
    try {
      // Find company by slug first
      const { createClient } = await import("@supabase/supabase-js");
      const sb = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: company } = await sb
        .from("companies")
        .select("id")
        .eq("slug", companySlug)
        .maybeSingle();

      if (!company) throw new Error("Company not found for slug: " + companySlug);

      await addFn({ data: { companyId: company.id, origin: newOrigin, bookingSlug: null } });
      setNewOrigin("");
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemove = async (entryId: string) => {
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const sb = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: company } = await sb
        .from("companies")
        .select("id")
        .eq("slug", companySlug)
        .maybeSingle();

      if (!company) throw new Error("Company not found");

      await removeFn({ data: { companyId: company.id, entryId } });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="min-h-screen bg-[var(--qf-ink)] text-[var(--qf-paper)]">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Link to="/admin" className="text-[var(--qf-acid)] hover:underline text-sm">
            ← Back to Admin
          </Link>
          <h1 className="text-2xl font-bold">Embed Settings</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 border-b border-white/10 pb-2">
          {(["allowlist", "analytics", "docs"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium rounded-t transition-colors ${
                activeTab === tab
                  ? "bg-[var(--qf-acid)] text-[var(--qf-ink)]"
                  : "text-white/60 hover:text-white"
              }`}
            >
              {tab === "allowlist" && "Origin Allowlist"}
              {tab === "analytics" && "Analytics"}
              {tab === "docs" && "Documentation"}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* Allowlist Tab */}
        {activeTab === "allowlist" && (
          <div>
            <div className="mb-6">
              <label className="block text-sm text-white/60 mb-2">Company Slug</label>
              <input
                type="text"
                value={companySlug}
                onChange={(e) => setCompanySlug(e.target.value)}
                placeholder="e.g., acme-studio"
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-sm text-white placeholder-white/30"
              />
            </div>

            <div className="flex gap-2 mb-6">
              <input
                type="text"
                value={newOrigin}
                onChange={(e) => setNewOrigin(e.target.value)}
                placeholder="https://example.com"
                className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded text-sm text-white placeholder-white/30"
              />
              <button
                onClick={handleAddOrigin}
                className="px-4 py-2 bg-[var(--qf-acid)] text-[var(--qf-ink)] text-sm font-medium rounded hover:opacity-90 transition-opacity"
              >
                Add Origin
              </button>
            </div>

            <p className="text-xs text-white/40 mb-4">
              Leave empty or add <code>*</code> to allow all origins. If no entries exist, all origins are allowed by default.
            </p>

            <div className="text-sm text-white/60">
              <p>Allowed origins will appear here once configured.</p>
              <p className="mt-2 text-xs">Enter a company slug above, then add origins.</p>
            </div>
          </div>
        )}

        {/* Analytics Tab */}
        {activeTab === "analytics" && (
          <div>
            <div className="mb-6">
              <label className="block text-sm text-white/60 mb-2">Company Slug</label>
              <input
                type="text"
                value={companySlug}
                onChange={(e) => setCompanySlug(e.target.value)}
                placeholder="e.g., acme-studio"
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-sm text-white placeholder-white/30"
              />
            </div>
            <p className="text-sm text-white/60">
              Embed analytics will appear here per origin, showing view/start/complete counts.
            </p>
          </div>
        )}

        {/* Documentation Tab */}
        {activeTab === "docs" && (
          <div className="prose prose-invert max-w-none">
            <h2 className="text-xl font-bold mb-4">Embed SDK Documentation</h2>
            <p className="text-sm text-white/80">
              Full documentation is available in <Link to="/docs" className="text-[var(--qf-acid)] hover:underline">/docs</Link> (see the Embedding guide).
            </p>
            <div className="mt-4 p-4 bg-white/5 border border-white/10 rounded font-mono text-xs">
              <p className="text-white/60 mb-2">Quick snippet:</p>
              <code>{`<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=YOUR_SLUG&mode=inline"></script>`}</code>
              <br />
              <code>{`<div data-que-booking="YOUR_SLUG"></div>`}</code>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
