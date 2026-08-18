/**
 * Phase 22: Developer Portal — /developers
 *
 * Public-facing developer documentation with:
 * - Quickstart guides (API booking, embed widget, webhooks)
 * - Interactive API reference links
 * - Snippet generator (embed code)
 * - SDK documentation
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export const Route = createFileRoute("/developers")({
  component: DevelopersPortalPage,
});

type QuickstartTab = "api" | "embed" | "webhooks";

const quickstartContent: Record<QuickstartTab, { title: string; description: string; code: string; steps: string[] }> = {
  api: {
    title: "Book Your First Appointment via API",
    description:
      "Create a booking programmatically using the QUE API v1. All endpoints are scoped to your API key's permissions.",
    code: `import { createClient, RateLimitError } from "@que/sdk";

const que = createClient({
  apiKey: process.env.QUE_API_KEY!,
});

async function bookAppointment() {
  try {
    const { data: booking } = await que.createBooking({
      service_id: "your-service-uuid",
      start_time: "2026-08-20T14:00:00Z",
      duration_min: 30,
      customer_name: "John Doe",
      customer_email: "john@example.com",
    });
    console.log("Booked:", booking.id);
  } catch (err) {
    if (err instanceof RateLimitError) {
      console.log("Retry after:", err.retryAfter, "seconds");
    }
    throw err;
  }
}

bookAppointment();`,
    steps: [
      "Create an API key at /account/developers",
      "Install @que/sdk: npm install @que/sdk",
      "Initialize the client with your key",
      "Call que.createBooking() with service ID and time",
      "Handle RateLimitError for automatic 429 retries",
    ],
  },
  embed: {
    title: "Add the Booking Widget to Your Site",
    description:
      "Embed the QUE booking widget directly into your page with pre-filled customer data.",
    code: `import { renderQueEmbed } from "@que/sdk/embed";

// Inline mode — renders in a container
const { destroy } = renderQueEmbed({
  tenantSlug: "acme-corp",
  container: document.getElementById("booking-widget"),
  mode: "inline",
  prefill: {
    name: "John Doe",
    email: "john@example.com",
  },
  darkMode: false,
  onBookingComplete: (data) => {
    console.log("Booking complete:", data.bookingId);
  },
});

// Cleanup on unmount
// destroy();`,
    steps: [
      "Copy your tenant slug from /admin/settings",
      "Add a container div to your page",
      "Call renderQueEmbed() with the container and mode",
      "Optionally pre-fill name/email for returning customers",
      "Listen to onBookingComplete for post-booking actions",
    ],
  },
  webhooks: {
    title: "Receive Booking Webhooks",
    description:
      "Subscribe to booking events and receive signed payloads at your endpoint.",
    code: `import { verifyWebhookSignature, parseWebhookEvent } from "@que/sdk/webhook";
import express from "express";

const app = express();
app.use(express.raw({ type: "application/json" }));

app.post("/webhooks/que", (req, res) => {
  const signature = req.headers["x-que-signature"];
  const body = req.body.toString("utf-8");

  // Verify signature
  const result = verifyWebhookSignature({
    secret: process.env.QUE_WEBHOOK_SECRET!,
    body,
    signature,
    toleranceSec: 300,
  });

  if (!result.ok) {
    res.status(401).send("Invalid signature");
    return;
  }

  // Parse event
  const event = parseWebhookEvent(body);
  if (event) {
    switch (event.event) {
      case "booking.created":
        console.log("New booking:", event.data);
        break;
      case "booking.cancelled":
        console.log("Booking cancelled:", event.data);
        break;
      case "payment.received":
        console.log("Payment received:", event.data);
        break;
    }
  }

  res.status(200).send("OK");
});

app.listen(3000);`,
    steps: [
      "Create a webhook subscription via API or dashboard",
      "Set your endpoint URL and secret",
      "Subscribe to events (booking.created, etc.)",
      "Verify x-que-signature on every request",
      "Parse the event and respond with 200",
    ],
  },
};

function SnippetGenerator() {
  const [tenantSlug, setTenantSlug] = useState("");
  const [mode, setMode] = useState<"inline" | "popup" | "floating">("inline");
  const [darkMode, setDarkMode] = useState(false);

  const snippet = `<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=${encodeURIComponent(tenantSlug || "your-slug")}&mode=${mode}${darkMode ? "&dark=1" : ""}"></script>`;

  return (
    <div className="bg-[--qf-ink] border border-[--qf-paper]/10 rounded-lg p-6">
      <h3 className="text-lg font-semibold text-[--qf-paper] mb-4">Embed Snippet Generator</h3>

      <div className="space-y-4 mb-6">
        <div>
          <label className="block text-sm text-[--qf-paper]/60 mb-1">Tenant Slug</label>
          <input
            type="text"
            value={tenantSlug}
            onChange={(e) => setTenantSlug(e.target.value)}
            placeholder="e.g., acme-corp"
            className="w-full px-3 py-2 bg-[--qf-paper]/5 border border-[--qf-paper]/20 rounded text-sm text-[--qf-paper] focus:outline-none focus:border-[--qf-acid]"
          />
        </div>

        <div>
          <label className="block text-sm text-[--qf-paper]/60 mb-1">Mode</label>
          <div className="flex gap-3">
            {(["inline", "popup", "floating"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs rounded border transition-colors ${
                  mode === m
                    ? "border-[--qf-acid] bg-[--qf-acid]/10 text-[--qf-acid]"
                    : "border-[--qf-paper]/20 text-[--qf-paper]/60 hover:border-[--qf-paper]/40"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-[--qf-paper]/60 cursor-pointer">
          <input
            type="checkbox"
            checked={darkMode}
            onChange={(e) => setDarkMode(e.target.checked)}
            className="accent-[--qf-acid]"
          />
          Dark mode
        </label>
      </div>

      <div className="bg-[--qf-paper]/5 rounded p-4 font-mono text-xs text-[--qf-acid] break-all">
        {snippet}
      </div>

      <button
        onClick={() => navigator.clipboard.writeText(snippet)}
        className="mt-3 text-xs text-[--qf-paper]/60 hover:text-[--qf-paper] underline"
      >
        Copy to clipboard
      </button>
    </div>
  );
}

function DevelopersPortalPage() {
  const [activeTab, setActiveTab] = useState<QuickstartTab>("api");
  const content = quickstartContent[activeTab];

  return (
    <div className="min-h-screen bg-[--qf-ink] text-[--qf-paper]">
      <PublicSiteNav />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        {/* Header */}
        <div className="mb-12">
          <h1 className="text-3xl font-bold text-[--qf-paper] mb-3">Developer Portal</h1>
          <p className="text-[--qf-paper]/60 text-lg max-w-2xl">
            Build integrations with QUE. Book appointments, embed the widget,
            and receive real-time booking events via webhooks.
          </p>
        </div>

        {/* Quick Links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-12">
          <Link
            to="/docs"
            search={{ slug: "api-v1" }}
            className="p-4 bg-[--qf-paper]/5 border border-[--qf-paper]/10 rounded-lg hover:border-[--qf-acid]/30 transition-colors"
          >
            <h3 className="font-semibold text-[--qf-acid] mb-1">API Reference</h3>
            <p className="text-xs text-[--qf-paper]/50">Full endpoint documentation</p>
          </Link>
          <Link
            to="/account/developers"
            className="p-4 bg-[--qf-paper]/5 border border-[--qf-paper]/10 rounded-lg hover:border-[--qf-acid]/30 transition-colors"
          >
            <h3 className="font-semibold text-[--qf-acid] mb-1">API Keys</h3>
            <p className="text-xs text-[--qf-paper]/50">Manage scoped keys</p>
          </Link>
          <div className="p-4 bg-[--qf-paper]/5 border border-[--qf-paper]/10 rounded-lg">
            <h3 className="font-semibold text-[--qf-acid] mb-1">@que/sdk</h3>
            <p className="text-xs text-[--qf-paper]/50">npm install @que/sdk</p>
          </div>
        </div>

        {/* Quickstart Tabs */}
        <div className="mb-8">
          <div className="flex gap-2 mb-6">
            {(["api", "embed", "webhooks"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 text-sm rounded transition-colors ${
                  activeTab === tab
                    ? "bg-[--qf-acid] text-[--qf-ink] font-semibold"
                    : "bg-[--qf-paper]/5 text-[--qf-paper]/60 hover:text-[--qf-paper]"
                }`}
              >
                {tab === "api" ? "API" : tab === "embed" ? "Embed Widget" : "Webhooks"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h2 className="text-xl font-semibold mb-2">{content.title}</h2>
              <p className="text-sm text-[--qf-paper]/60 mb-4">{content.description}</p>

              <h3 className="text-sm font-semibold text-[--qf-acid] mb-2">Steps</h3>
              <ol className="space-y-1 mb-6">
                {content.steps.map((step, i) => (
                  <li key={i} className="text-xs text-[--qf-paper]/70 flex gap-2">
                    <span className="text-[--qf-acid] font-mono">{i + 1}.</span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div className="bg-[--qf-paper]/5 rounded-lg p-4 overflow-x-auto">
              <pre className="text-xs font-mono text-[--qf-paper]/80 whitespace-pre-wrap">
                {content.code}
              </pre>
            </div>
          </div>
        </div>

        {/* Snippet Generator */}
        <div className="mb-12">
          <SnippetGenerator />
        </div>

        {/* SDK Info */}
        <div className="bg-[--qf-paper]/5 border border-[--qf-paper]/10 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-[--qf-paper] mb-3">@que/sdk</h2>
          <p className="text-sm text-[--qf-paper]/60 mb-4">
            Official TypeScript client with typed methods, automatic 429 retry with
            Retry-After respect, and explicit error types for rate-limit, unauthorized,
            forbidden, and conflict responses.
          </p>
          <div className="flex flex-wrap gap-2">
            <code className="px-2 py-1 bg-[--qf-ink] rounded text-xs font-mono text-[--qf-acid]">
              QueClient
            </code>
            <code className="px-2 py-1 bg-[--qf-ink] rounded text-xs font-mono text-[--qf-acid]">
              RateLimitError
            </code>
            <code className="px-2 py-1 bg-[--qf-ink] rounded text-xs font-mono text-[--qf-acid]">
              UnauthorizedError
            </code>
            <code className="px-2 py-1 bg-[--qf-ink] rounded text-xs font-mono text-[--qf-acid]">
              ForbiddenError
            </code>
            <code className="px-2 py-1 bg-[--qf-ink] rounded text-xs font-mono text-[--qf-acid]">
              ConflictError
            </code>
          </div>
        </div>
      </div>

      <QueSiteFooter />
    </div>
  );
}
