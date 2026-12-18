/**
 * QUE Platform Control Plane — shared list-input contract.
 *
 * Control-plane lists are server-paginated: the client sends page/pageSize
 * (+ optional search), the server returns one page and the exact total.
 * This replaces the fetch-everything-then-slice pattern (listTenants +
 * usePagination) that cannot scale past a few hundred tenants and leaks
 * the full table to the browser. Client-side usePagination stays for
 * already-bounded lists.
 */
import { z } from "zod";

export const MAX_PAGE_SIZE = 100;

/**
 * Postgres uuid shape (8-4-4-4-12 hex). Deliberately NOT zod .uuid():
 * that enforces RFC version/variant nibbles and rejects legitimate
 * stored ids (seeded/imported rows such as 44444444-4444-4444-4444-...)
 * that Postgres itself accepts, which made user detail unavailable
 * for those accounts in Wave 5 disposable verification.
 */
export const idSchema = z
  .string()
  .regex(
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
    "Invalid UUID",
  );

export const pageInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).default(25),
  search: z.string().trim().max(120).optional(),
});
export type PageInput = z.infer<typeof pageInputSchema>;

/** Inclusive PostgREST .range() bounds for a 1-based page. */
export function pageRange(input: Pick<PageInput, "page" | "pageSize">): {
  from: number;
  to: number;
} {
  const from = (input.page - 1) * input.pageSize;
  return { from, to: from + input.pageSize - 1 };
}

export interface PaginatedResult<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export function paginatedResult<T>(
  rows: T[],
  total: number,
  input: Pick<PageInput, "page" | "pageSize">,
): PaginatedResult<T> {
  return {
    rows,
    total,
    page: input.page,
    pageSize: input.pageSize,
    pageCount: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

/**
 * Escape a user search term for a PostgREST ilike pattern. Backslash,
 * % and _ are LIKE metacharacters; commas/parentheses break .or() filter
 * grammar. Returns null for empty input so callers can skip the filter.
 */
export function ilikePattern(search: string | undefined | null): string | null {
  const term = (search ?? "").trim();
  if (!term) return null;
  const escaped = term.replace(/[\\%_(),]/g, (ch) => `\\${ch}`);
  return `%${escaped}%`;
}
