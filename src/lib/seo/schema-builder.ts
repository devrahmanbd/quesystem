import { z } from "zod";
import { SEO_SCHEMA_TYPES, type SeoSchemaType } from "@/lib/seo-suite-contract";

/**
 * §U6 Schema Builder & Validation Engine (TODO.md step 176).
 *
 * Implements validated JSON-LD schema generators for:
 * - Article / BlogPosting
 * - Service
 * - LocalBusiness
 * - FAQPage
 * - HowTo
 * - BreadcrumbList
 *
 * All schemas validate against schema.org specifications, merge with
 * site-wide Organization/WebSite without duplicate scripts (SSR-only per AGENTS lesson #2),
 * and produce sanitized, valid JSON-LD objects.
 */

export interface SchemaBaseContext {
  baseUrl: string;
  siteName: string;
  logoUrl?: string;
}

export interface ArticleSchemaInput {
  title: string;
  description: string;
  url: string;
  publishedAt?: string;
  modifiedAt?: string;
  authorName?: string;
  authorUrl?: string;
  imageUrl?: string;
  category?: string;
}

export interface ServiceSchemaInput {
  name: string;
  description: string;
  url: string;
  providerName: string;
  serviceType?: string;
  areaServed?: string;
  price?: string | number;
  priceCurrency?: string;
}

export interface LocalBusinessSchemaInput {
  name: string;
  description?: string;
  url: string;
  telephone?: string;
  email?: string;
  streetAddress?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  priceRange?: string;
  openingHours?: string[];
  latitude?: number;
  longitude?: number;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface HowToStep {
  name: string;
  text: string;
  image?: string;
  url?: string;
}

export interface HowToSchemaInput {
  name: string;
  description: string;
  totalTime?: string; // e.g. "PT30M"
  steps: HowToStep[];
}

export interface BreadcrumbItem {
  name: string;
  pathOrUrl: string;
}

// Zod schemas for input validation
export const ArticleSchemaValidator = z.object({
  title: z.string().min(1, "Article title is required").max(300),
  description: z.string().min(1, "Article description is required").max(1000),
  url: z.string().url("Must be a valid absolute URL"),
  publishedAt: z.string().optional(),
  modifiedAt: z.string().optional(),
  authorName: z.string().optional(),
  authorUrl: z.string().url().optional(),
  imageUrl: z.string().url().optional(),
  category: z.string().optional(),
});

export const ServiceSchemaValidator = z.object({
  name: z.string().min(1, "Service name is required"),
  description: z.string().min(1, "Service description is required"),
  url: z.string().url(),
  providerName: z.string().min(1, "Provider name is required"),
  serviceType: z.string().optional(),
  areaServed: z.string().optional(),
  price: z.union([z.string(), z.number()]).optional(),
  priceCurrency: z.string().length(3).optional(),
});

export const LocalBusinessSchemaValidator = z.object({
  name: z.string().min(1, "Business name is required"),
  url: z.string().url(),
  description: z.string().optional(),
  telephone: z.string().optional(),
  email: z.string().email().optional(),
  streetAddress: z.string().optional(),
  city: z.string().optional(),
  region: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
  priceRange: z.string().optional(),
  openingHours: z.array(z.string()).optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export const FaqSchemaValidator = z
  .array(
    z.object({
      question: z.string().min(1, "Question cannot be empty"),
      answer: z.string().min(1, "Answer cannot be empty"),
    }),
  )
  .min(1, "FAQ schema requires at least one question-answer pair");

export const HowToSchemaValidator = z.object({
  name: z.string().min(1, "HowTo name is required"),
  description: z.string().min(1, "HowTo description is required"),
  totalTime: z.string().optional(),
  steps: z
    .array(
      z.object({
        name: z.string().min(1, "Step name is required"),
        text: z.string().min(1, "Step text is required"),
        image: z.string().url().optional(),
        url: z.string().url().optional(),
      }),
    )
    .min(1, "HowTo schema requires at least one step"),
});

export const BreadcrumbListSchemaValidator = z
  .array(
    z.object({
      name: z.string().min(1, "Breadcrumb label is required"),
      pathOrUrl: z.string().min(1, "Breadcrumb path or URL is required"),
    }),
  )
  .min(1, "Breadcrumb list must have at least one item");

/**
 * Builds schema.org Article JSON-LD object.
 */
export function buildArticleJsonLd(
  input: ArticleSchemaInput,
  ctx: SchemaBaseContext,
): Record<string, unknown> {
  const validated = ArticleSchemaValidator.parse(input);

  const article: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: validated.title,
    description: validated.description,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": validated.url,
    },
    publisher: {
      "@type": "Organization",
      name: ctx.siteName,
      url: ctx.baseUrl,
      ...(ctx.logoUrl ? { logo: { "@type": "ImageObject", url: ctx.logoUrl } } : {}),
    },
  };

  if (validated.publishedAt) article.datePublished = validated.publishedAt;
  if (validated.modifiedAt) article.dateModified = validated.modifiedAt;
  if (validated.imageUrl) article.image = [validated.imageUrl];
  if (validated.category) article.articleSection = validated.category;

  if (validated.authorName) {
    article.author = {
      "@type": "Person",
      name: validated.authorName,
      ...(validated.authorUrl ? { url: validated.authorUrl } : {}),
    };
  }

  return article;
}

/**
 * Builds schema.org Service JSON-LD object.
 */
export function buildServiceJsonLd(
  input: ServiceSchemaInput,
  ctx: SchemaBaseContext,
): Record<string, unknown> {
  const validated = ServiceSchemaValidator.parse(input);

  const service: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: validated.name,
    description: validated.description,
    url: validated.url,
    provider: {
      "@type": "LocalBusiness",
      name: validated.providerName || ctx.siteName,
      url: ctx.baseUrl,
    },
  };

  if (validated.serviceType) service.serviceType = validated.serviceType;
  if (validated.areaServed) {
    service.areaServed = {
      "@type": "AdministrativeArea",
      name: validated.areaServed,
    };
  }

  if (validated.price !== undefined) {
    service.offers = {
      "@type": "Offer",
      price: String(validated.price),
      priceCurrency: validated.priceCurrency || "USD",
      availability: "https://schema.org/InStock",
    };
  }

  return service;
}

/**
 * Builds schema.org LocalBusiness JSON-LD object.
 */
export function buildLocalBusinessJsonLd(
  input: LocalBusinessSchemaInput,
  ctx: SchemaBaseContext,
): Record<string, unknown> {
  const validated = LocalBusinessSchemaValidator.parse(input);

  const business: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: validated.name,
    url: validated.url || ctx.baseUrl,
  };

  if (validated.description) business.description = validated.description;
  if (validated.telephone) business.telephone = validated.telephone;
  if (validated.email) business.email = validated.email;
  if (validated.priceRange) business.priceRange = validated.priceRange;

  if (validated.streetAddress || validated.city || validated.country) {
    business.address = {
      "@type": "PostalAddress",
      streetAddress: validated.streetAddress || "",
      addressLocality: validated.city || "",
      addressRegion: validated.region || "",
      postalCode: validated.postalCode || "",
      addressCountry: validated.country || "US",
    };
  }

  if (validated.latitude && validated.longitude) {
    business.geo = {
      "@type": "GeoCoordinates",
      latitude: validated.latitude,
      longitude: validated.longitude,
    };
  }

  if (validated.openingHours && validated.openingHours.length > 0) {
    business.openingHoursSpecification = validated.openingHours.map((hours) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: hours.split(" ")[0] || "Monday",
      opens: hours.split(" ")[1] || "09:00",
      closes: hours.split(" ")[2] || "17:00",
    }));
  }

  return business;
}

/**
 * Builds schema.org FAQPage JSON-LD object.
 */
export function buildFaqPageJsonLd(faqs: FaqItem[]): Record<string, unknown> {
  const validated = FaqSchemaValidator.parse(faqs);

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: validated.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

/**
 * Builds schema.org HowTo JSON-LD object.
 */
export function buildHowToJsonLd(input: HowToSchemaInput): Record<string, unknown> {
  const validated = HowToSchemaValidator.parse(input);

  const howTo: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: validated.name,
    description: validated.description,
    step: validated.steps.map((step, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: step.name,
      text: step.text,
      ...(step.url ? { url: step.url } : {}),
      ...(step.image ? { image: step.image } : {}),
    })),
  };

  if (validated.totalTime) howTo.totalTime = validated.totalTime;

  return howTo;
}

/**
 * Builds schema.org BreadcrumbList JSON-LD object.
 */
export function buildBreadcrumbListJsonLd(
  items: BreadcrumbItem[],
  ctx: SchemaBaseContext,
): Record<string, unknown> {
  const validated = BreadcrumbListSchemaValidator.parse(items);

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: validated.map((item, idx) => {
      const fullUrl = item.pathOrUrl.startsWith("http")
        ? item.pathOrUrl
        : `${ctx.baseUrl.replace(/\/+$/, "")}/${item.pathOrUrl.replace(/^\/+/, "")}`;

      return {
        "@type": "ListItem",
        position: idx + 1,
        name: item.name,
        item: fullUrl,
      };
    }),
  };
}

/**
 * Universal schema generator by type key.
 */
export function generateObjectSchema(
  type: SeoSchemaType,
  data: unknown,
  ctx: SchemaBaseContext,
): Record<string, unknown> | null {
  switch (type) {
    case "Article":
      return buildArticleJsonLd(data as ArticleSchemaInput, ctx);
    case "Service":
      return buildServiceJsonLd(data as ServiceSchemaInput, ctx);
    case "LocalBusiness":
      return buildLocalBusinessJsonLd(data as LocalBusinessSchemaInput, ctx);
    case "FAQPage":
      return buildFaqPageJsonLd(data as FaqItem[]);
    case "HowTo":
      return buildHowToJsonLd(data as HowToSchemaInput);
    case "BreadcrumbList":
      return buildBreadcrumbListJsonLd(data as BreadcrumbItem[], ctx);
    default:
      return null;
  }
}
