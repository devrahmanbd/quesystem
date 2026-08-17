import { solutionPages } from "@/lib/marketing-content";
import { SOLUTIONS_REQUIRED_LINKS } from "@/lib/solutions-content-contract";

export const SOLUTIONS_HUB_ROUTE = "/solutions" as const;

export const SUPPORTED_SOLUTION_SLUGS = [
  "clinics-medspas",
  "studios-salons",
  "multi-location-teams",
] as const;

export type SupportedSolutionSlug = (typeof SUPPORTED_SOLUTION_SLUGS)[number];

export interface SolutionRouteContract {
  readonly path: string;
  readonly slug?: SupportedSolutionSlug;
  readonly title: string;
  readonly description: string;
  readonly canonical: string;
  readonly requiresLongFormReview: boolean;
}

export function getSolutionRouteContract(slug: SupportedSolutionSlug): SolutionRouteContract {
  const page = solutionPages[slug];
  if (!page) {
    throw new Error(`Missing governed solution content for ${slug}`);
  }

  return {
    path: `${SOLUTIONS_HUB_ROUTE}/${slug}`,
    slug,
    title: page.title,
    description: page.description,
    canonical: `${SOLUTIONS_HUB_ROUTE}/${slug}`,
    requiresLongFormReview: true,
  };
}

export const SOLUTIONS_ROUTE_CONTRACT: readonly SolutionRouteContract[] = [
  {
    path: SOLUTIONS_HUB_ROUTE,
    title: "Solutions — QUE booking workflows for service teams",
    description:
      "Evidence-led booking workflows for clinics, studios, salons, and multi-location service teams.",
    canonical: SOLUTIONS_HUB_ROUTE,
    requiresLongFormReview: true,
  },
  ...SUPPORTED_SOLUTION_SLUGS.map(getSolutionRouteContract),
];

export function isSupportedSolutionPath(path: string): boolean {
  return SOLUTIONS_ROUTE_CONTRACT.some((route) => route.path === path);
}

export function getMissingSolutionInternalLinks(markdown: string): readonly string[] {
  return SOLUTIONS_REQUIRED_LINKS.filter((link) => !markdown.includes(link));
}
