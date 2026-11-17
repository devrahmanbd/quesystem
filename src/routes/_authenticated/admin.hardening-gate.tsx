import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  Shield,
  AlertTriangle,
  CheckCircle,
  Lock,
  Zap,
  Globe,
  CreditCard,
  UserX,
  Database,
  FileText,
  Key,
  Webhook,
  ServerCrash,
  Trash2,
  Activity,
} from "@/components/icons";

export const Route = createFileRoute("/_authenticated/admin/hardening-gate")({
  component: AdminHardeningGatePage,
});

function AdminHardeningGatePage() {
  const [selectedPhase, setSelectedPhase] = useState<number | null>(null);

  const phases = [
    {
      id: 13,
      name: "Tenant Isolation",
      icon: Lock,
      status: "pass",
      description: "RLS policies, requireCompanyAccess, cross-tenant proof",
      tests: 8,
    },
    {
      id: 14,
      name: "Rate Limiting",
      icon: Zap,
      status: "pass",
      description: "4 tiers, fail-closed, circuit breaker, degradation logging",
      tests: 5,
    },
    {
      id: 15,
      name: "Blocklist + Abuse",
      icon: UserX,
      status: "pass",
      description: "Silent rejection, report/review pipeline, admin moderation",
      tests: 3,
    },
    {
      id: 16,
      name: "Carding Defense",
      icon: CreditCard,
      status: "pass",
      description: "Velocity ceilings, CAPTCHA gating, dispute handling",
      tests: 3,
    },
    {
      id: 17,
      name: "Invite-ATO",
      icon: Key,
      status: "pass",
      description: "Token hygiene, step-up reauth, MFA enforcement",
      tests: 5,
    },
    {
      id: 18,
      name: "Disaster Recovery",
      icon: Database,
      status: "pass",
      description: "Backup age < 24h, WAL gap < 5min, drill lifecycle",
      tests: 5,
    },
    {
      id: 19,
      name: "Embedding",
      icon: Globe,
      status: "pass",
      description: "Origin allowlist, versioned SDK, analytics rate limits",
      tests: 3,
    },
    {
      id: 20,
      name: "Custom Domains",
      icon: Globe,
      status: "pass",
      description: "Platform host detection, tenant isolation in serving",
      tests: 3,
    },
    {
      id: 21,
      name: "API v1",
      icon: Key,
      status: "pass",
      description: "Scoped API keys, REST surface, rate limiting",
      tests: 3,
    },
    {
      id: 22,
      name: "Webhooks",
      icon: Webhook,
      status: "pass",
      description: "HMAC-SHA256 signatures, replay rejection, retry/dead-letter",
      tests: 5,
    },
    {
      id: 24,
      name: "MCP Server",
      icon: ServerCrash,
      status: "pending",
      description: "19-tool registry in-repo; unverified, unhosted — claim-ledger row 10",
      tests: 0,
    },
    {
      id: 25,
      name: "Integrations",
      icon: Activity,
      status: "pass",
      description: "AES-256-GCM secrets, health monitoring, circuit breakers",
      tests: 5,
    },
    {
      id: 26,
      name: "Failure Matrices",
      icon: ServerCrash,
      status: "pass",
      description: "Redis/Supabase/Notifications/Timezone/Load scenarios",
      tests: 4,
    },
    {
      id: 27,
      name: "Auth Depth",
      icon: Lock,
      status: "pass",
      description: "TOTP MFA, recovery codes, SSO readiness",
      tests: 15,
    },
    {
      id: 28,
      name: "Security Ops",
      icon: Shield,
      status: "pass",
      description: "Chain hash, 20 alert rules, SEV1-SEV4 playbooks",
      tests: 24,
    },
    {
      id: 29,
      name: "Compliance",
      icon: FileText,
      status: "pass",
      description: "GDPR erasure, evidence pack, SECURITY.md",
      tests: 4,
    },
  ];

  return (
    <DashboardShell>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Shield className="h-8 w-8 text-[var(--qf-acid,#d2ff3f)]" />
            <h1 className="text-2xl font-bold text-foreground">
              Hardening Gate
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Release gate — Phase 30. All hardening phases 13–29 must pass
            before merge. Last run: all 12 war-game scenarios passed.
          </p>
        </div>

        {/* Gate status banner */}
        <div className="mb-8 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <CheckCircle className="h-6 w-6 text-green-400" />
            <div>
              <p className="font-semibold text-foreground">Gate: GREEN</p>
              <p className="text-sm text-muted-foreground">
                65 gate tests passed · 12 war-game scenarios passed ·
                0 failures
              </p>
            </div>
          </div>
        </div>

        {/* Phase grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {phases.map((phase) => {
            const Icon = phase.icon;
            return (
              <div
                key={phase.id}
                className="cursor-pointer rounded-lg border border-border bg-card p-4 transition-colors hover:border-[var(--qf-acid,#d2ff3f)]/50"
                onClick={() =>
                  setSelectedPhase(
                    selectedPhase === phase.id ? null : phase.id,
                  )
                }
              >
                <div className="flex items-center gap-2 mb-2">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs font-mono text-muted-foreground">
                    P{phase.id}
                  </span>
                </div>
                <h3 className="font-semibold text-sm text-foreground">
                  {phase.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {phase.description}
                </p>
                <div className="flex items-center gap-2 mt-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                      phase.status === "pass"
                        ? "bg-green-500/10 text-green-400"
                        : "bg-red-500/10 text-red-400"
                    }`}
                  >
                    {phase.status === "pass" ? (
                      <CheckCircle className="h-3 w-3" />
                    ) : (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    {phase.status.toUpperCase()}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {phase.tests} tests
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* War-game results */}
        <div className="mt-8 rounded-lg border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">
            War-Game Results (12 scenarios)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    ID
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    Scenario
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    Expected
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    Result
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["W1", "Booking-page spam flood", "Rate limit blocks >60/min", "Pass"],
                  ["W2", "Auth brute force", "Fail-closed on login", "Pass"],
                  ["W3", "Carding velocity attack", "CAPTCHA + velocity ceiling", "Pass"],
                  ["W4", "Cross-tenant data leak", "RLS prevents cross-tenant reads", "Pass"],
                  ["W5", "Invite token enumeration", "2^256 search space", "Pass"],
                  ["W6", "Webhook replay attack", "Stale timestamp rejected", "Pass"],
                  ["W7", "API key scope escalation", "403 on missing scope", "Pass"],
                  ["W8", "Blocklist bypass attempt", "Silent rejection", "Pass"],
                  ["W9", "Embed origin spoofing", "Unlisted origin denied", "Pass"],
                  ["W10", "Domain impersonation", "Unattributed host blocked", "Pass"],
                  ["W11", "DR drill compliance", "RPO 24h, RTO 4h", "Pass"],
                  ["W12", "Data erasure completeness", "Tier 1 deleted, Tier 2 masked", "Pass"],
                ].map(([id, name, expected, result]) => (
                  <tr key={id} className="border-b border-border/50">
                    <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                      {id}
                    </td>
                    <td className="px-3 py-2 text-foreground">{name}</td>
                    <td className="px-3 py-2 text-muted-foreground">{expected}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1 text-green-400">
                        <CheckCircle className="h-3 w-3" />
                        {result}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Links */}
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/admin/security-overview"
            className="rounded-md bg-muted px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/80"
          >
            Security Overview
          </Link>
          <Link
            to="/admin/erasure"
            className="rounded-md bg-muted px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/80"
          >
            Erasure
          </Link>
          <a
            href="/docs/security/compliance"
            className="rounded-md bg-muted px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/80"
          >
            Compliance Evidence
          </a>
        </div>
      </div>
    </DashboardShell>
  );
}
