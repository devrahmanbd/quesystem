import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface InternalLinkSuggestion {
  id: string;
  title: string;
  slug: string;
  url: string;
  type: "post" | "page";
  overlapScore: number;
  matchingKeywords: string[];
}

/**
 * Extracts normalized keyword tokens from a string.
 */
function extractKeywordTokens(text: string): string[] {
  const STOP_WORDS = new Set([
    "a",
    "about",
    "above",
    "after",
    "again",
    "against",
    "all",
    "am",
    "an",
    "and",
    "any",
    "are",
    "aren't",
    "as",
    "at",
    "be",
    "because",
    "been",
    "before",
    "being",
    "below",
    "between",
    "both",
    "but",
    "by",
    "can't",
    "cannot",
    "could",
    "couldn't",
    "did",
    "didn't",
    "do",
    "does",
    "doesn't",
    "doing",
    "don't",
    "down",
    "during",
    "each",
    "few",
    "for",
    "from",
    "further",
    "had",
    "hadn't",
    "has",
    "hasn't",
    "have",
    "haven't",
    "having",
    "he",
    "he'd",
    "he'll",
    "he's",
    "her",
    "here",
    "here's",
    "hers",
    "herself",
    "him",
    "himself",
    "his",
    "how",
    "how's",
    "i",
    "i'd",
    "i'll",
    "i'm",
    "i've",
    "if",
    "in",
    "into",
    "is",
    "isn't",
    "it",
    "it's",
    "its",
    "itself",
    "let's",
    "me",
    "more",
    "most",
    "mustn't",
    "my",
    "myself",
    "no",
    "nor",
    "not",
    "of",
    "off",
    "on",
    "once",
    "only",
    "or",
    "other",
    "ought",
    "our",
    "ours",
    "ourselves",
    "out",
    "over",
    "own",
    "same",
    "shan't",
    "she",
    "she'd",
    "she'll",
    "she's",
    "should",
    "shouldn't",
    "so",
    "some",
    "such",
    "than",
    "that",
    "that's",
    "the",
    "their",
    "theirs",
    "them",
    "themselves",
    "then",
    "there",
    "there's",
    "these",
    "they",
    "they'd",
    "they'll",
    "they're",
    "they've",
    "this",
    "those",
    "through",
    "to",
    "too",
    "under",
    "until",
    "up",
    "very",
    "was",
    "wasn't",
    "we",
    "we'd",
    "we'll",
    "we're",
    "we've",
    "were",
    "weren't",
    "what",
    "what's",
    "when",
    "when's",
    "where",
    "where's",
    "which",
    "while",
    "who",
    "who's",
    "whom",
    "why",
    "why's",
    "with",
    "won't",
    "would",
    "wouldn't",
    "you",
    "you'd",
    "you'll",
    "you're",
    "you've",
    "your",
    "yours",
    "yourself",
    "yourselves",
  ]);

  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

/**
 * §U6 Internal-Linking Suggestion Engine (TODO.md step 181).
 *
 * Compares current editor content and focus keywords against published
 * posts and pages in the same company tenant. Ranks candidates by keyword overlap.
 */
export const getInternalLinkSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        currentId: z.string().optional(),
        title: z.string().optional(),
        content: z.string().optional(),
        focusKeyword: z.string().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<InternalLinkSuggestion[]> => {
    const { companyId, currentId, title = "", content = "", focusKeyword = "" } = data;

    // Aggregate tokens from current article
    const currentTokens = new Set([
      ...extractKeywordTokens(title),
      ...extractKeywordTokens(focusKeyword),
      ...extractKeywordTokens(content.slice(0, 3000)), // scan initial 3000 chars
    ]);

    if (currentTokens.size === 0) return [];

    // Query published posts and pages
    const [{ data: posts }, { data: pages }, { data: company }] = await Promise.all([
      context.supabase
        .from("posts")
        .select("id, title, slug, excerpt, published_at")
        .eq("company_id", companyId)
        .eq("status", "published")
        .neq("id", currentId || "00000000-0000-0000-0000-000000000000")
        .limit(50),
      context.supabase
        .from("pages")
        .select("id, title, slug")
        .eq("company_id", companyId)
        .eq("status", "published")
        .neq("id", currentId || "00000000-0000-0000-0000-000000000000")
        .limit(50),
      context.supabase
        .from("companies")
        .select("slug, custom_domain, custom_domain_status")
        .eq("id", companyId)
        .maybeSingle(),
    ]);

    const companySlug = company?.slug || "";
    const prefix =
      company?.custom_domain_status === "verified" && company?.custom_domain
        ? ""
        : `/u/${companySlug}`;

    const suggestions: InternalLinkSuggestion[] = [];

    // Score posts
    for (const post of posts ?? []) {
      const candidateTokens = [
        ...extractKeywordTokens(post.title || ""),
        ...extractKeywordTokens(post.excerpt || ""),
      ];

      const matches: string[] = [];
      for (const token of candidateTokens) {
        if (currentTokens.has(token) && !matches.includes(token)) {
          matches.push(token);
        }
      }

      if (matches.length > 0) {
        suggestions.push({
          id: post.id,
          title: post.title,
          slug: post.slug,
          url: `${prefix}/blog/${post.slug}`,
          type: "post",
          overlapScore: matches.length,
          matchingKeywords: matches.slice(0, 5),
        });
      }
    }

    // Score pages
    for (const page of pages ?? []) {
      const candidateTokens = extractKeywordTokens(page.title || "");

      const matches: string[] = [];
      for (const token of candidateTokens) {
        if (currentTokens.has(token) && !matches.includes(token)) {
          matches.push(token);
        }
      }

      if (matches.length > 0) {
        suggestions.push({
          id: page.id,
          title: page.title,
          slug: page.slug,
          url: `${prefix}/${page.slug}`,
          type: "page",
          overlapScore: matches.length * 1.2, // slight boost for static pages
          matchingKeywords: matches.slice(0, 5),
        });
      }
    }

    // Return top 8 suggestions ordered by overlapScore descending
    return suggestions.sort((a, b) => b.overlapScore - a.overlapScore).slice(0, 8);
  });
