import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  getAllIntegrations,
  getCapabilityMatrix,
  type IntegrationDefinition,
  type IntegrationCategory,
} from "@/lib/integration-registry.server";
import type { CircuitState } from "@/lib/integration-health.server";

export const Route = createFileRoute("/_authenticated/admin/integrations")({
  component: AdminIntegrationsPage,
});

// --- Server Functions ---

const getIntegrationsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const registry = getAllIntegrations();
    const matrix = getCapabilityMatrix();
    const categories: IntegrationCategory[] = [
      "calendar",
      "payments",
      "telephony",
      "crm",
      "notifications",
    ];

    return {
      registry,
      matrix,
      categories,
    };
  });

const getHealthStatusFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // Get the user's company
    const { data: company } = await supabase
      .from("companies" as never)
      .select("id")
      .eq("owner_id", userId)
      .maybeSingle();

    if (!company) {
      return { health: [], circuits: [] };
    }

    const companyId = (company as any).id as string;

    const { data: health } = await supabase
      .from("integration_health_status" as never)
      .select("*")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false });

    const healthRows = (health ?? []) as any[];

    return {
      health: healthRows.map((h: any) => ({
        integration_id: h.integration_id as string,
        status: h.status as string,
        circuit_state: h.circuit_state as string,
        consecutive_failures: h.consecutive_failures as number,
        updated_at: h.updated_at as string,
      })),
      circuits: healthRows
        .filter((h: any) => h.circuit_state !== "closed")
        .map((h: any) => ({
          integration: h.integration_id as string,
          state: h.circuit_state as CircuitState,
          consecutiveFailures: h.consecutive_failures as number,
          openedAt: h.circuit_opened_at as string | null,
        })),
    };
  });

// --- Types ---

interface HealthEntry {
  integration_id: string;
  status: string;
  circuit_state: string;
  consecutive_failures: number;
  updated_at: string;
}

interface CircuitEntry {
  integration: string;
  state: CircuitState;
  consecutiveFailures: number;
  openedAt: string | null;
}

// --- Component ---

function AdminIntegrationsPage() {
  const [registry, setRegistry] = useState<IntegrationDefinition[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [healthStatus, setHealthStatus] = useState<Record<string, HealthEntry>>({});
  const [circuits, setCircuits] = useState<CircuitEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>("all");

  useEffect(() => {
    Promise.all([getIntegrationsFn(), getHealthStatusFn()])
      .then(([regResult, healthResult]) => {
        if (regResult) {
          setRegistry(regResult.registry);
          setCategories(regResult.categories as unknown as string[]);
        }
        if (healthResult) {
          const statusMap: Record<string, HealthEntry> = {};
          for (const h of healthResult.health) {
            statusMap[h.integration_id] = h;
          }
          setHealthStatus(statusMap);
          setCircuits(healthResult.circuits);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07111f] flex items-center justify-center">
        <div className="text-[#edf2f0] font-mono text-sm animate-pulse">
          Loading integrations...
        </div>
      </div>
    );
  }

  const filtered =
    activeCategory === "all" ? registry : registry.filter((i) => i.category === activeCategory);

  const healthyCount = Object.values(healthStatus).filter((h) => h.status === "healthy").length;
  const authExpiredCount = Object.values(healthStatus).filter(
    (h) => h.status === "auth_expired",
  ).length;
  const outageCount = Object.values(healthStatus).filter(
    (h) => h.status === "upstream_outage",
  ).length;
  const circuitsOpenCount = circuits.filter((c) => c.state === "open").length;

  return (
    <div className="min-h-screen bg-[#07111f] text-[#edf2f0]">
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2" style={{ fontFamily: "Sora, sans-serif" }}>
            Integration Platform
          </h1>
          <p className="text-[#a78bfa] text-sm font-mono">
            Manage connectors, monitor health, and configure secrets.
          </p>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {["all", ...categories].map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded text-sm font-mono transition-colors ${
                activeCategory === cat
                  ? "bg-[#d2ff3f] text-[#07111f] font-bold"
                  : "bg-[#1a2a3f] text-[#edf2f0] hover:bg-[#243450]"
              }`}
            >
              {cat === "all" ? "All" : cat.charAt(0).toUpperCase() + cat.slice(1)}
            </button>
          ))}
        </div>

        {/* Integration Cards */}
        <div className="grid gap-4">
          {filtered.map((integration) => {
            const health = healthStatus[integration.id];
            const isProduction = integration.readiness === "production";
            const circuitOpen = circuits.some(
              (c) => c.integration === integration.id && c.state === "open",
            );

            return (
              <div
                key={integration.id}
                className={`border rounded-lg p-4 transition-all ${
                  circuitOpen
                    ? "border-[#ff7a59] bg-[#ff7a59]/5"
                    : health?.status === "auth_expired"
                      ? "border-[#ff7a59]/50 bg-[#ff7a59]/5"
                      : "border-[#1a2a3f] bg-[#0d1b2e]"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-base">{integration.name}</h3>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-mono ${
                          isProduction
                            ? "bg-[#d2ff3f]/20 text-[#d2ff3f]"
                            : integration.readiness === "beta"
                              ? "bg-[#6fd8ff]/20 text-[#6fd8ff]"
                              : "bg-[#a78bfa]/20 text-[#a78bfa]"
                        }`}
                      >
                        {integration.readiness}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-mono bg-[#1a2a3f] text-[#a78bfa]">
                        v{integration.version}
                      </span>
                    </div>
                    <p className="text-sm text-[#edf2f0]/70 mb-2">{integration.description}</p>
                    <div className="flex gap-1 flex-wrap">
                      {integration.capabilities.map((cap) => (
                        <span
                          key={cap}
                          className="px-2 py-0.5 rounded text-xs font-mono bg-[#1a2a3f] text-[#6fd8ff]"
                        >
                          {cap}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-xs font-mono px-2 py-1 rounded ${
                        health?.status === "healthy" || !health
                          ? "text-[#d2ff3f]"
                          : health?.status === "auth_expired"
                            ? "text-[#ff7a59]"
                            : health?.status === "upstream_outage"
                              ? "text-[#ff7a59]"
                              : "text-[#6fd8ff]"
                      }`}
                    >
                      {health?.status ?? "not configured"}
                    </div>
                    {circuitOpen && (
                      <div className="text-xs font-mono text-[#ff7a59] mt-1">⚡ Circuit OPEN</div>
                    )}
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#1a2a3f] flex items-center justify-between text-xs font-mono text-[#edf2f0]/50">
                  <span>Auth: {integration.authMethod}</span>
                  <span>{integration.rateLimitPerMinute} req/min upstream</span>
                  <span>{integration.category}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Capability Matrix */}
        <div className="mt-8 border-t border-[#1a2a3f] pt-6">
          <h2 className="text-xl font-bold mb-4">Capability Matrix</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-mono">
              <thead>
                <tr className="text-[#a78bfa] border-b border-[#1a2a3f]">
                  <th className="text-left py-2 pr-4">Integration</th>
                  <th className="text-center py-2 px-2">Sync</th>
                  <th className="text-center py-2 px-2">Push</th>
                  <th className="text-center py-2 px-2">Pull</th>
                  <th className="text-center py-2 px-2">Webhooks</th>
                  <th className="text-center py-2 px-2">Two-Way</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((i) => (
                  <tr key={i.id} className="border-b border-[#1a2a3f]/50">
                    <td className="py-2 pr-4">{i.name}</td>
                    <td className="text-center py-2 px-2">
                      {i.capabilities.includes("sync") ? "✓" : "—"}
                    </td>
                    <td className="text-center py-2 px-2">
                      {i.capabilities.includes("push") ? "✓" : "—"}
                    </td>
                    <td className="text-center py-2 px-2">
                      {i.capabilities.includes("pull") ? "✓" : "—"}
                    </td>
                    <td className="text-center py-2 px-2">
                      {i.capabilities.includes("webhooks") ? "✓" : "—"}
                    </td>
                    <td className="text-center py-2 px-2">
                      {i.capabilities.includes("two_way") ? "✓" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Health Summary */}
        <div className="mt-8 border-t border-[#1a2a3f] pt-6">
          <h2 className="text-xl font-bold mb-4">Health Summary</h2>
          {Object.keys(healthStatus).length === 0 ? (
            <p className="text-sm text-[#edf2f0]/50 font-mono">
              No integrations configured yet. Connect an integration to see health status.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-[#0d1b2e] border border-[#1a2a3f] rounded p-4">
                <div className="text-2xl font-bold text-[#d2ff3f]">{healthyCount}</div>
                <div className="text-xs text-[#edf2f0]/50 font-mono mt-1">Healthy</div>
              </div>
              <div className="bg-[#0d1b2e] border border-[#1a2a3f] rounded p-4">
                <div className="text-2xl font-bold text-[#ff7a59]">{authExpiredCount}</div>
                <div className="text-xs text-[#edf2f0]/50 font-mono mt-1">Auth Expired</div>
              </div>
              <div className="bg-[#0d1b2e] border border-[#1a2a3f] rounded p-4">
                <div className="text-2xl font-bold text-[#ff7a59]">{outageCount}</div>
                <div className="text-xs text-[#edf2f0]/50 font-mono mt-1">Upstream Outage</div>
              </div>
              <div className="bg-[#0d1b2e] border border-[#1a2a3f] rounded p-4">
                <div className="text-2xl font-bold text-[#6fd8ff]">{circuitsOpenCount}</div>
                <div className="text-xs text-[#edf2f0]/50 font-mono mt-1">Circuits Open</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
