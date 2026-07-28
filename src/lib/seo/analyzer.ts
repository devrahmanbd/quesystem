// Yoast/Rank-Math style SEO analyzer. Pure TS, runs on client and server.

export type CheckSeverity = "good" | "warn" | "bad";
export interface SeoCheck {
  id: string;
  group:
    | "basic"
    | "title"
    | "description"
    | "content"
    | "media"
    | "schema"
    | "technical"
    | "modern";
  severity: CheckSeverity;
  passed: boolean;
  message: string;
  fix?: string;
}

export interface SeoInput {
  title?: string | null;
  description?: string | null;
  focusKeyword?: string | null;
  slug?: string | null;
  content?: string | null; // markdown or plaintext
  ogImage?: string | null;
  canonical?: string | null;
  schemaType?: string | null;
  authorName?: string | null;
  robotsIndex?: boolean;
}

export interface SeoReport {
  score: number; // 0-100
  checks: SeoCheck[];
  stats: { words: number; density: number; readability: number };
}

function stripMd(s: string): string {
  return s
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/[#>*_~\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(s: string): number {
  if (!s) return 0;
  return s.split(/\s+/).filter(Boolean).length;
}

function fleschReadingEase(text: string): number {
  const sentences = Math.max(1, (text.match(/[.!?]+/g) || []).length);
  const words = countWords(text);
  if (!words) return 0;
  const syllables = text
    .toLowerCase()
    .split(/\s+/)
    .reduce((sum, w) => sum + Math.max(1, (w.match(/[aeiouy]+/g) || []).length), 0);
  return Math.round(206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words));
}

function contains(haystack: string | null | undefined, needle: string): boolean {
  if (!haystack || !needle) return false;
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export function analyzeSeo(input: SeoInput): SeoReport {
  const checks: SeoCheck[] = [];
  const kw = (input.focusKeyword ?? "").trim();
  const plain = stripMd(input.content ?? "");
  const words = countWords(plain);
  const firstPara = plain.split(/\n|\.\s/)[0] ?? "";
  const density =
    kw && words
      ? Math.round(((plain.toLowerCase().split(kw.toLowerCase()).length - 1) / words) * 10000) / 100
      : 0;
  const readability = fleschReadingEase(plain);

  const push = (c: SeoCheck) => checks.push(c);

  // Title
  const title = (input.title ?? "").trim();
  push({
    id: "title.length",
    group: "title",
    severity: title.length >= 30 && title.length <= 60 ? "good" : title.length ? "warn" : "bad",
    passed: title.length >= 30 && title.length <= 60,
    message: `Title length: ${title.length} chars (target 30–60).`,
    fix: "Aim for 50–60 characters with the focus keyword near the start.",
  });
  if (kw) {
    push({
      id: "title.kw",
      group: "title",
      severity: contains(title, kw) ? "good" : "bad",
      passed: contains(title, kw),
      message: contains(title, kw)
        ? "Focus keyword present in title."
        : "Focus keyword missing from title.",
    });
  }

  // Description
  const desc = (input.description ?? "").trim();
  push({
    id: "desc.length",
    group: "description",
    severity: desc.length >= 120 && desc.length <= 160 ? "good" : desc.length ? "warn" : "bad",
    passed: desc.length >= 120 && desc.length <= 160,
    message: `Meta description: ${desc.length} chars (target 120–160).`,
  });
  if (kw) {
    push({
      id: "desc.kw",
      group: "description",
      severity: contains(desc, kw) ? "good" : "warn",
      passed: contains(desc, kw),
      message: contains(desc, kw)
        ? "Focus keyword in meta description."
        : "Add focus keyword to meta description.",
    });
  }

  // Slug
  if (kw && input.slug) {
    const slugOk = contains(input.slug.replace(/-/g, " "), kw);
    push({
      id: "slug.kw",
      group: "basic",
      severity: slugOk ? "good" : "warn",
      passed: slugOk,
      message: slugOk ? "Slug contains focus keyword." : "Add focus keyword to the URL slug.",
    });
  }

  // Content
  push({
    id: "content.words",
    group: "content",
    severity: words >= 600 ? "good" : words >= 300 ? "warn" : "bad",
    passed: words >= 600,
    message: `Word count: ${words} (300+ acceptable, 600+ recommended).`,
  });
  if (kw) {
    push({
      id: "content.firstPara",
      group: "content",
      severity: contains(firstPara, kw) ? "good" : "warn",
      passed: contains(firstPara, kw),
      message: contains(firstPara, kw)
        ? "Focus keyword in opening paragraph."
        : "Mention focus keyword in the first paragraph.",
    });
    push({
      id: "content.density",
      group: "content",
      severity: density >= 0.5 && density <= 2.5 ? "good" : density === 0 ? "bad" : "warn",
      passed: density >= 0.5 && density <= 2.5,
      message: `Keyword density: ${density}% (target 0.5–2.5%).`,
    });
  }
  push({
    id: "content.readability",
    group: "content",
    severity: readability >= 60 ? "good" : readability >= 40 ? "warn" : "bad",
    passed: readability >= 60,
    message: `Flesch reading ease: ${readability} (60+ good, 40–60 ok).`,
  });

  // Media
  const hasImage = /!\[[^\]]*\]\([^)]+\)/.test(input.content ?? "") || !!input.ogImage;
  push({
    id: "media.image",
    group: "media",
    severity: hasImage ? "good" : "warn",
    passed: hasImage,
    message: hasImage ? "Page has imagery." : "Add at least one image with descriptive alt text.",
  });
  push({
    id: "media.og",
    group: "media",
    severity: input.ogImage ? "good" : "warn",
    passed: !!input.ogImage,
    message: input.ogImage
      ? "Social share image set."
      : "Set an Open Graph image for richer link previews.",
  });

  // Schema
  push({
    id: "schema.set",
    group: "schema",
    severity: input.schemaType ? "good" : "warn",
    passed: !!input.schemaType,
    message: input.schemaType
      ? `Schema type: ${input.schemaType}.`
      : "Pick a schema.org type for richer search results.",
  });

  // Technical
  push({
    id: "tech.canonical",
    group: "technical",
    severity: input.canonical ? "good" : "warn",
    passed: !!input.canonical,
    message: input.canonical
      ? "Canonical URL set."
      : "Canonical URL not set — defaults to the page URL.",
  });
  push({
    id: "tech.index",
    group: "technical",
    severity: input.robotsIndex === false ? "warn" : "good",
    passed: input.robotsIndex !== false,
    message: input.robotsIndex === false ? "Page is set to noindex." : "Page is indexable.",
  });

  // Modern (E-E-A-T / 2026)
  push({
    id: "modern.author",
    group: "modern",
    severity: input.authorName ? "good" : "warn",
    passed: !!input.authorName,
    message: input.authorName
      ? "Author identified — improves E-E-A-T."
      : "Add an author/byline to strengthen E-E-A-T.",
  });
  push({
    id: "modern.helpful",
    group: "modern",
    severity: words >= 300 && density <= 3 ? "good" : "warn",
    passed: words >= 300 && density <= 3,
    message: "Helpful-content heuristic (length + low stuffing).",
  });

  const weight = (c: SeoCheck) => (c.severity === "good" ? 1 : c.severity === "warn" ? 0.5 : 0);
  const score = checks.length
    ? Math.round((checks.reduce((s, c) => s + weight(c), 0) / checks.length) * 100)
    : 0;

  return { score, checks, stats: { words, density, readability } };
}
