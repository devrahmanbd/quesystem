import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  BookingEmbedOriginSchema,
  ChangeBookingEmbedOriginInputSchema,
  CreateBookingEmbedPublicationInputSchema,
  RevokeBookingEmbedPublicationInputSchema,
  governedEmbedSnippet,
} from "@/lib/governed-booking-embeds";

const root = resolve(__dirname, "../..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20260827130000_governed_booking_embed_publications.sql"),
  "utf8",
);
const contracts = readFileSync(resolve(root, "src/lib/governed-booking-embeds.ts"), "utf8");
const serverBoundary = readFileSync(
  resolve(root, "src/lib/governed-booking-embeds.functions.ts"),
  "utf8",
);
const bookingRoute = readFileSync(resolve(root, "src/routes/u.$slug.book.tsx"), "utf8");
const loaderRoute = readFileSync(resolve(root, "src/routes/embed/que-embed.v2.ts"), "utf8");
const legacyV1Route = readFileSync(resolve(root, "src/routes/embed/que-embed.v1.ts"), "utf8");
const legacyRawLoader = readFileSync(resolve(root, "src/routes/api/public/embed.$.ts"), "utf8");
const legacyCheckOrigin = readFileSync(
  resolve(root, "src/routes/api/public/embed.check-origin.ts"),
  "utf8",
);
const legacyAnalytics = readFileSync(
  resolve(root, "src/routes/api/public/embed.analytics.ts"),
  "utf8",
);
const capabilityRegistry = readFileSync(resolve(root, "src/lib/capability-registry.ts"), "utf8");
const dashboardConsole = readFileSync(
  resolve(root, "src/routes/_authenticated/dashboard.embed.tsx"),
  "utf8",
);

const publicationId = "11111111-1111-4111-8111-111111111111";
const operationId = "22222222-2222-4222-8222-222222222222";

describe("Phase 6 governed booking embed contract", () => {
  it("accepts only normalized exact public HTTPS parent origins", () => {
    expect(BookingEmbedOriginSchema.parse(" HTTPS://WWW.Example.COM ")).toBe(
      "https://www.example.com",
    );
    expect(BookingEmbedOriginSchema.parse("https://booking.partner.example")).toBe(
      "https://booking.partner.example",
    );

    for (const origin of [
      "*",
      "null",
      "",
      "http://example.com",
      "https://example.com/with-a-path",
      "https://example.com:8443",
      "https://localhost",
      "https://app.localhost",
      "https://app.local",
      "https://127.0.0.1",
      "javascript:alert(1)",
    ]) {
      expect(() => BookingEmbedOriginSchema.parse(origin), origin).toThrow();
    }
  });

  it("requires opaque publication IDs, optimistic versions, and replay IDs for every lifecycle command", () => {
    expect(
      CreateBookingEmbedPublicationInputSchema.parse({
        companyId: "33333333-3333-4333-8333-333333333333",
        bookingSlug: "acme-studio",
        origin: "https://www.example.com",
        operationId,
      }).operationId,
    ).toBe(operationId);
    expect(
      ChangeBookingEmbedOriginInputSchema.parse({
        publicationId,
        expectedVersion: 1,
        operationId,
        command: "add",
        origin: "https://booking.example.com",
      }).command,
    ).toBe("add");
    expect(() =>
      RevokeBookingEmbedPublicationInputSchema.parse({
        publicationId,
        expectedVersion: 1,
        operationId,
        reason: " ",
      }),
    ).toThrow();
  });

  it("copies an absolute QUE loader URL rather than a URL relative to the third-party host", () => {
    const snippet = governedEmbedSnippet("https://que.qubickle.com", "acme-studio", publicationId);
    expect(snippet).toContain(
      'src="https://que.qubickle.com/embed/que-embed/v2?booking=acme-studio&publication=',
    );
    expect(snippet).toContain(`data-que-booking-publication="${publicationId}"`);
    expect(snippet).not.toContain('src="/embed/');
    expect(() =>
      governedEmbedSnippet("javascript:alert(1)", "acme-studio", publicationId),
    ).toThrow();
  });

  it("uses one owner-aware `embeds.manage` capability without preserving a parallel legacy key", () => {
    expect(migration).toContain("('embeds.manage', 'bookings'");
    expect(migration).toContain("DELETE FROM public.permissions WHERE key = 'embed.manage'");
    expect(migration).toContain("company.owner_id = auth.uid()");
    expect(migration).toContain("public.has_permission(auth.uid(), 'embeds.manage'");
    expect(capabilityRegistry).toContain('"embeds.manage"');
    expect(capabilityRegistry).not.toContain('"embed.manage"');
    expect(serverBoundary).toContain("_user_id: context.userId");
    expect(serverBoundary).toContain("_company_id: companyId");
    expect(serverBoundary).toContain("company.owner_id === context.userId");
  });

  it("makes persistence atomic, versioned, replay-safe, immutable, tenant-scoped, and least-privilege", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.booking_embed_publications");
    expect(migration).toContain(
      "CREATE TABLE IF NOT EXISTS public.booking_embed_publication_origins",
    );
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.booking_embed_lifecycle_events");
    expect(migration).toContain("operation_id uuid NOT NULL UNIQUE");
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain("booking_embed_operation_conflict");
    expect(migration).toContain("booking_embed_replay_unavailable");
    expect(migration).toContain("booking_embed_lifecycle_events_immutable");
    expect(migration).toContain(
      "REVOKE ALL ON public.booking_embed_lifecycle_events FROM PUBLIC, anon, authenticated, service_role",
    );
    expect(migration).toContain(
      "GRANT SELECT ON public.booking_embed_lifecycle_events TO service_role",
    );
    expect(migration).not.toContain(
      "GRANT ALL ON public.booking_embed_lifecycle_events TO service_role",
    );
    expect(migration).toContain("REVOKE EXECUTE ON FUNCTION public.record_embed_event");
    expect(migration).toContain("REVOKE EXECUTE ON FUNCTION public.check_embed_allowed");
  });

  it("fails closed unless an active publication belongs to a publishable booking tenant", () => {
    expect(migration).toContain("company.is_published = true");
    expect(migration).toContain("company.is_suspended = false");
    expect(migration).toContain("coalesce(array_length(origins, 1), 0) = 0");
    expect(serverBoundary).toContain("frameAncestors: \"frame-ancestors 'none'\", isActive: false");
    expect(bookingRoute).toContain("await applyEmbedFrameAncestors(embedPolicy.frameAncestors)");
    expect(bookingRoute).toContain("isEmbed && !embedPolicy.isActive");
    expect(bookingRoute).toContain("Open booking page");
  });

  it("constrains loader resize messages by QUE origin, frame source, and opaque publication", () => {
    expect(loaderRoute).toContain("event.origin !== expectedQueOrigin");
    expect(loaderRoute).toContain("event.data.queEmbedPublication !== publicationId");
    expect(loaderRoute).toContain("event.source === frame.contentWindow");
    expect(loaderRoute).toContain(
      'frame.setAttribute("sandbox", "allow-forms allow-scripts allow-popups allow-popups-to-escape-sandbox")',
    );
    expect(bookingRoute).toContain("queEmbedPublication: publicationId");
    expect(bookingRoute).toContain("parentOrigin,");
    expect(bookingRoute).not.toContain(
      "postMessage(" +
        "\n" +
        '        { type: "que:height", queEmbedPublication: publicationId, height: h },' +
        "\n" +
        '        "*"',
    );
  });

  it("retires all legacy public authority and anonymous analytics routes with no-store 410 responses", () => {
    for (const source of [legacyV1Route, legacyRawLoader, legacyCheckOrigin, legacyAnalytics]) {
      expect(source).toContain("status: 410");
      expect(source).toContain('"Cache-Control": "no-store"');
      expect(source).not.toContain("createClient");
      expect(source).not.toContain("record_embed_event");
      expect(source).not.toContain("check_embed_allowed");
    }
    expect(dashboardConsole).toContain("Does not verify domain ownership");
    expect(dashboardConsole).toContain(
      "Does not configure custom domains, standalone forms, email, webhooks, queues, or\n              providers.",
    );
    expect(contracts).not.toContain("wildcard");
  });
});
