/**
 * Site-wide keyword map.
 *
 * Every public marketing page declares a short, focused keyword set for its
 * primary commercial intent. These lists are kept tight on purpose: a small
 * number of genuinely relevant phrases per page beats a long generic list.
 * All lists deliberately include the brand tokens "QUE" and "QUBICKLE" so
 * brand searches land on the right page.
 *
 * Consumed by public routes via `publicMetaFor(path, { keywords })`.
 */
export const PAGE_KEYWORDS: Record<string, string[]> = {
  "/": [
    "que booking system",
    "appointment scheduling software with deposit",
    "no show protection booking system",
    "clinic and salon appointment scheduling",
    "treatment room scheduling software",
    "multi location booking software",
    "online booking platform",
    "que",
    "qubickle",
  ],
  "/features": [
    "que features",
    "room and equipment scheduling",
    "automated appointment reminder system",
    "multi practitioner calendar management",
    "deposit hold booking software",
    "digital intake waivers",
    "online booking features",
    "scheduling software features",
  ],
  "/why-que": [
    "why que",
    "que vs calendly",
    "que vs acuity",
    "que vs mindbody",
    "booking platform comparison",
    "self-hosted booking software",
    "private appointment platform",
    "que booking",
  ],
  "/pricing": [
    "que pricing",
    "booking software pricing",
    "flat rate scheduling software",
    "transparent booking platform cost",
    "scheduling software without commission",
    "que subscription plans",
  ],
  "/solutions": [
    "appointment booking solutions",
    "solutions for service businesses",
    "que solutions",
    "industry booking templates",
  ],
  "/compare": [
    "calendly alternative",
    "cal com alternative",
    "acuity scheduling alternative",
    "fresha alternative",
    "scheduling software comparison",
    "que vs calendly",
    "que vs cal com",
    "que",
    "qubickle",
  ],
  "/solutions/studios-salons": [
    "salon appointment management",
    "studio booking system",
    "salon scheduling software",
    "booking software for salons",
  ],
  "/solutions/clinics-medspas": [
    "clinic appointment management",
    "med spa scheduling software",
    "clinic booking system",
    "med spa booking",
  ],
  "/solutions/multi-location-teams": [
    "multi-location scheduling",
    "multi-location booking software",
    "centralized appointment management",
    "booking software for multiple locations",
  ],
  "/platform/booking-engine": [
    "booking engine",
    "que booking engine",
    "appointment booking engine",
    "headless booking platform",
  ],
  "/platform/payments": [
    "booking payments",
    "scheduling payment processing",
    "payment collection for bookings",
    "que payments platform",
  ],
  "/platform/integrations": [
    "booking integrations",
    "scheduling software integrations",
    "que integrations",
    "calendar integrations",
  ],
  "/platform/analytics": [
    "booking analytics",
    "scheduling analytics platform",
    "appointment reporting",
    "que analytics",
  ],
  "/documentation": [
    "que documentation",
    "que platform documentation",
    "booking platform documentation",
  ],
  "/docs": [
    "que docs",
    "que documentation",
    "que developer documentation",
    "que api documentation",
  ],
  "/resources": [
    "que resources",
    "booking guides",
    "scheduling resources",
    "que learning resources",
  ],
  "/security": [
    "que security",
    "booking platform security",
    "tenant isolation",
    "data protection que",
  ],
  "/about": [
    "about que",
    "que company",
    "qubickle",
    "que booking about",
  ],
  "/contact": [
    "que contact",
    "que support contact",
    "qubickle contact",
    "booking software contact",
  ],
  "/legal/privacy": [
    "que privacy policy",
    "qubickle privacy policy",
    "que privacy",
  ],
  "/legal/terms": [
    "que terms of service",
    "que terms",
    "qubickle terms of service",
  ],
  "/refund-policy": [
    "que refund policy",
    "qubickle refund policy",
    "que refunds",
  ],
  "/status": [
    "que status",
    "que service status",
    "que platform status",
  ],
  "/blog": [
    "que journal",
    "appointment management blog",
    "productivity blog",
    "que blog",
  ],
};

/** Look up the keyword list for a public route, falling back to an empty list. */
export function keywordsFor(path: string): string[] {
  const exact = PAGE_KEYWORDS[path];
  if (exact) return exact;
  // Strip trailing slash for a forgiving lookup.
  if (path.endsWith("/")) {
    const trimmed = PAGE_KEYWORDS[path.slice(0, -1)];
    if (trimmed) return trimmed;
  }
  return [];
}
