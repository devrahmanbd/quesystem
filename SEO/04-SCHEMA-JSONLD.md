# QUE by Qubickle — Modern Schema.org JSON-LD Semantic Architecture

**Document ID:** `QUE-SEO-SCHEMA-04`  
**Standards:** Schema.org Core v26+ | Google Search Central Specifications (2026 Updated)  
**Platform Invariant:** SSR-Only Hydration Guard (`typeof window !== "undefined" ? [] : [...]`)  
**Parent Organization:** Qubickle  
**Date:** September 2026  

---

## 1. Architectural Guardrails & 2026 Schema Compliance

In accordance with Google's updated Search Essentials and primary-source schema guidelines:
1. **SSR-Only Emission (TanStack Start Invariant #2):** All `<script type="application/ld+json">` tags must be rendered exclusively during Server-Side Rendering (SSR). Rendering schema on both client and SSR trees causes duplicate entity nodes in DOM parsing and hydration mismatches.
2. **Post-May 2026 Google Schema Deprecations:**
   - **`FAQPage`:** Google completely retired FAQ rich results for all websites on May 7, 2026. Do NOT deploy `FAQPage` expecting SERP accordion expansions. Retain Q&A semantics strictly via `QAPage` if user-contributed, or present clean semantic HTML `<details>` and `<summary>` for on-page UX.
   - **`HowTo`:** Deprecated by Google in September 2023. Never output `HowTo` markup.
   - **Retired Carousels & Badges:** `ClaimReview`, `SpecialAnnouncement`, `EstimatedSalary`, and `CourseInfo` are retired. Focus entirely on `SoftwareApplication`, `Organization`, `Service`, `TechArticle`, and `BreadcrumbList`.
3. **Entity Disambiguation with `@id` URIs:** Every top-level entity is anchored with a deterministic `@id` URI (`https://que.qubickle.com/#software`, `https://qubickle.com/#organization`) enabling search crawlers and AI graphs to resolve cross-entity references without ambiguity.

---

## 2. Core Platform Schema: `SoftwareApplication`

*To be embedded on the Flagship Landing Page (`/`), Product Overview (`/features`), and Architecture pages.*

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      "@id": "https://que.qubickle.com/#software",
      "name": "QUE",
      "alternateName": ["QUE Booking Engine", "QUE Floor System"],
      "description": "Multi-tenant appointment scheduling engine, visual CMS, and operational floor-management platform featuring 3-way resource constraint locking, live workline triage, and self-hosted Docker deployment.",
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "Linux, Cloudflare Workers, Docker, macOS, Windows",
      "softwareVersion": "2.4.0",
      "releaseNotes": "https://que.qubickle.com/resources/changelog",
      "creator": {
        "@type": "Organization",
        "@id": "https://qubickle.com/#organization"
      },
      "url": "https://que.qubickle.com",
      "screenshot": [
        "https://que.qubickle.com/marketing/que-product-booking.png",
        "https://que.qubickle.com/marketing/que-product-schedule.png",
        "https://que.qubickle.com/marketing/que-home-flow.png"
      ],
      "featureList": [
        "Three-Way Availability Constraint Engine (Practitioner ∩ Room ∩ Equipment)",
        "Live Operational Floor Workline (Now, Next, At-Risk States)",
        "Self-Hosted Docker Stack with Zero-Downtime Blue-Green Rollback",
        "Visual CMS Page Builder with Sub-300KB Zero-Jank Public Renderer",
        "Native Model Context Protocol (MCP) Server for AI Agent Scheduling",
        "Stripe Pre-Authorized Deposit Holds and No-Show Penalty Protection",
        "Multi-Tenant PostgreSQL Row-Level Security (RLS) Isolation",
        "Direct Carrier Telephony SMS Dispatching"
      ],
      "offers": [
        {
          "@type": "Offer",
          "name": "Starter Tier",
          "price": "29.00",
          "priceCurrency": "USD",
          "billingDuration": "P1M",
          "availability": "https://schema.org/InStock",
          "url": "https://que.qubickle.com/pricing"
        },
        {
          "@type": "Offer",
          "name": "Growth Tier",
          "price": "79.00",
          "priceCurrency": "USD",
          "billingDuration": "P1M",
          "availability": "https://schema.org/InStock",
          "url": "https://que.qubickle.com/pricing"
        },
        {
          "@type": "Offer",
          "name": "Platform Enterprise Tier",
          "price": "199.00",
          "priceCurrency": "USD",
          "billingDuration": "P1M",
          "availability": "https://schema.org/InStock",
          "url": "https://que.qubickle.com/pricing"
        },
        {
          "@type": "Offer",
          "name": "Self-Hosted Private Appliance",
          "price": "499.00",
          "priceCurrency": "USD",
          "billingDuration": "P1M",
          "availability": "https://schema.org/InStock",
          "url": "https://que.qubickle.com/pricing"
        }
      ]
    },
    {
      "@type": "Organization",
      "@id": "https://qubickle.com/#organization",
      "name": "Qubickle",
      "url": "https://qubickle.com",
      "logo": "https://que.qubickle.com/logo-qubickle.svg",
      "sameAs": [
        "https://github.com/devrahmanbd/quesystem",
        "https://twitter.com/qubickle",
        "https://linkedin.com/company/qubickle"
      ],
      "contactPoint": {
        "@type": "ContactPoint",
        "contactType": "Technical Support & Sales",
        "email": "operations@qubickle.com",
        "availableLanguage": ["English"]
      }
    }
  ]
}
```

---

## 3. Specialized Vertical Solution Schema: `Service`

*To be embedded on `/solutions/clinics`, `/solutions/studios`, and `/solutions/multi-location`.*

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Service",
      "@id": "https://que.qubickle.com/solutions/clinics#service",
      "name": "Clinical Appointment & Floor Capacity Orchestration",
      "serviceType": "Medical & Aesthetic Clinic Scheduling Software",
      "provider": {
        "@type": "SoftwareApplication",
        "@id": "https://que.qubickle.com/#software"
      },
      "description": "Deterministic healthcare and aesthetics scheduling engine guaranteeing simultaneous clearance of medical practitioners, sanitized treatment rooms, and surgical equipment.",
      "areaServed": {
        "@type": "AdministrativeArea",
        "name": "Global"
      },
      "hasOfferCatalog": {
        "@type": "OfferCatalog",
        "name": "Clinic Scheduling Capabilities",
        "itemListElement": [
          {
            "@type": "Offer",
            "itemOffered": {
              "@type": "Service",
              "name": "3-Way Compound Availability Constraint Engine"
            }
          },
          {
            "@type": "Offer",
            "itemOffered": {
              "@type": "Service",
              "name": "Automated Treatment Room Sanitization Buffers"
            }
          },
          {
            "@type": "Offer",
            "itemOffered": {
              "@type": "Service",
              "name": "HIPAA-Compliant Digital Patient Intake & Consent"
            }
          },
          {
            "@type": "Offer",
            "itemOffered": {
              "@type": "Service",
              "name": "Stripe Card Pre-Authorization for No-Show Prevention"
            }
          }
        ]
      }
    }
  ]
}
```

---

## 4. Technical Documentation & Developer Schema: `TechArticle`

*To be embedded on `/developers`, `/documentation`, and technical articles.*

```json
{
  "@context": "https://schema.org",
  "@type": "TechArticle",
  "headline": "Integrating the QUE Model Context Protocol (MCP) Server for AI Agent Scheduling",
  "alternativeHeadline": "Building Autonomous Appointment Booking Workflows with Anthropic Claude, Gemini, and QUE MCP Server",
  "description": "A comprehensive engineering guide to connecting AI agents directly to QUE booking infrastructure using the standardized Model Context Protocol (MCP) transport.",
  "inLanguage": "en-US",
  "author": {
    "@type": "Organization",
    "name": "Qubickle Engineering",
    "url": "https://qubickle.com"
  },
  "publisher": {
    "@type": "Organization",
    "@id": "https://qubickle.com/#organization"
  },
  "datePublished": "2026-09-10T00:00:00Z",
  "dateModified": "2026-09-13T00:00:00Z",
  "mainEntityOfPage": "https://que.qubickle.com/developers/mcp-server",
  "dependencies": "Node.js >= 20, @modelcontextprotocol/sdk, @que/sdk",
  "proficiencyLevel": "Advanced",
  "about": [
    {
      "@type": "Thing",
      "name": "Model Context Protocol",
      "sameAs": "https://modelcontextprotocol.io"
    },
    {
      "@type": "Thing",
      "name": "Appointment Scheduling API"
    }
  ]
}
```

---

## 5. Breadcrumb Hierarchy Schema: `BreadcrumbList`

*To be dynamically emitted on all nested routes (e.g. `/solutions/clinics`, `/platform/self-host`).*

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": "https://que.qubickle.com"
    },
    {
      "@type": "ListItem",
      "position": 2,
      "name": "Platform",
      "item": "https://que.qubickle.com/platform"
    },
    {
      "@type": "ListItem",
      "position": 3,
      "name": "Scheduling Engine",
      "item": "https://que.qubickle.com/platform/scheduling-engine"
    }
  ]
}
```

---

## 6. Implementation Pattern in TanStack Start (Invariant #2 Guard)

To prevent client hydration duplicate schemas, wrap all JSON-LD injections in our SSR check:

```tsx
// src/components/seo/SsrJsonLd.tsx
import * as React from "react";

interface SsrJsonLdProps {
  schema: Record<string, any>;
}

export function SsrJsonLd({ schema }: SsrJsonLdProps) {
  // Invariant #2: Render exclusively during server-side execution
  if (typeof window !== "undefined") {
    return null;
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema),
      }}
    />
  );
}
```
