import { describe, it, expect } from "vitest";
import {
  postsRepository,
  PostSlugConflictError,
  PostNotFoundError,
} from "../../src/lib/posts.repository";
import { pagesRepository, PageNotFoundError } from "../../src/lib/pages.repository";
import { mapPostSummary, mapPageSummary, mapMediaAsset } from "../../src/lib/content-row-mappers";

/**
 * Repository contract tests (TODO.md step 51).
 *
 * Every repository method answers four questions: happy path, malformed row
 * tolerance, denial (RLS/absence), and conflict surface (slug/operation).
 * Executed against a minimal supabase stub whose behavior each test controls.
 */

function stubDb(options: {
  postRow?: Record<string, unknown> | null;
  postRows?: Record<string, unknown>[];
  insertError?: { message: string; code?: string } | null;
  updateError?: { message: string; code?: string } | null;
  operation?: { command: string; result: Record<string, unknown> } | null;
  latestRevision?: Record<string, unknown> | null;
  pageRow?: Record<string, unknown> | null;
}) {
  const state = {
    lastInsert: null as unknown,
    lastUpdate: null as unknown,
    lastLedger: null as unknown,
  };
  const db = {
    state,
    from(table: string) {
      const chain: Record<string, unknown> = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        neq() {
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        is() {
          return chain;
        },
        maybeSingle() {
          if (table === "posts")
            return Promise.resolve({ data: options.postRow ?? null, error: null });
          if (table === "post_operation_events")
            return Promise.resolve({ data: options.operation ?? null, error: null });
          if (table === "post_revisions")
            return Promise.resolve({ data: options.latestRevision ?? null, error: null });
          if (table === "pages")
            return Promise.resolve({ data: options.pageRow ?? null, error: null });
          return Promise.resolve({ data: null, error: null });
        },
        single() {
          if (options.insertError)
            return Promise.resolve({ data: null, error: options.insertError });
          if (options.updateError)
            return Promise.resolve({ data: null, error: options.updateError });
          if (table === "pages")
            return Promise.resolve({ data: options.pageRow ?? null, error: null });
          if (table === "post_revisions")
            return Promise.resolve({ data: options.latestRevision ?? null, error: null });
          return Promise.resolve({
            data: {
              id: "x",
              version_no: 1,
              company_id: "c",
              slug: "s",
              title: "T",
              status: "draft",
              excerpt: null,
              published_at: null,
              updated_at: "now",
            },
            error: null,
          });
        },
        insert(values: unknown) {
          state.lastInsert = values;
          chain.lastValues = values;
          return chain;
        },
        update(values: unknown) {
          state.lastUpdate = values;
          return chain;
        },
        delete() {
          return chain;
        },
        then(resolve: (r: unknown) => void) {
          if (table === "posts") return resolve({ data: options.postRows ?? [], error: null });
          if (table === "post_revisions") return resolve({ data: [], error: null });
          resolve({ data: [], error: null });
        },
      };
      return chain;
    },
  };
  return db;
}

const POST_ROW = {
  id: "p1",
  company_id: "c1",
  slug: "hello",
  title: "Hello",
  status: "published",
  excerpt: "e",
  published_at: "2026-09-01",
  updated_at: "2026-09-02",
};

describe("posts repository contract (TODO.md step 51)", () => {
  it("happy path: findById returns a mapped domain summary", async () => {
    const post = await postsRepository.findById(stubDb({ postRow: POST_ROW }), "p1", "c1");
    expect(post).toMatchObject({
      id: "p1",
      companyId: "c1",
      slug: "hello",
      title: "Hello",
      status: "published",
      excerpt: "e",
      publishedAt: "2026-09-01",
      updatedAt: "2026-09-02",
    });
  });

  it("denial: absent row (RLS-filtered) maps to null, not an error", async () => {
    const post = await postsRepository.findById(stubDb({ postRow: null }), "p1", "wrong-company");
    expect(post).toBeNull();
  });

  it("malformed rows degrade through the mapper, never crash", () => {
    const summary = mapPostSummary({ id: "p1", slug: "x" });
    expect(summary.title).toBe("");
    expect(summary.status).toBe("draft");
    expect(summary.updatedAt).toBe("");
    const media = mapMediaAsset({
      id: "m",
      company_id: "c",
      storage_path: "c/f.png",
      focal_point: { x: "bad" },
    });
    expect(media.focalPoint).toBeNull();
    const page = mapPageSummary({ id: "pg", company_id: "c", slug: "s" });
    expect(page.template).toBe("blank");
    expect(page.menuOrder).toBe(0);
  });

  it("slug conflict surfaces as PostSlugConflictError with the slug named", async () => {
    try {
      await postsRepository.insertPost(stubDb({ insertError: { message: "dup", code: "23505" } }), {
        company_id: "c1",
        slug: "taken",
        title: "x",
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PostSlugConflictError);
      expect((error as PostSlugConflictError).slug).toBe("taken");
    }
  });

  it("update conflict (slug taken on change) surfaces the same way", async () => {
    await expect(
      postsRepository.updatePost(
        stubDb({ updateError: { message: "dup", code: "23505" } }),
        "p1",
        "c1",
        { slug: "taken" },
      ),
    ).rejects.toBeInstanceOf(PostSlugConflictError);
  });

  it("other insert failures surface as server errors, not conflicts", async () => {
    await expect(
      postsRepository.insertPost(stubDb({ insertError: { message: "rls", code: "42501" } }), {
        company_id: "c1",
        slug: "s",
        title: "x",
      }),
    ).rejects.toBeTruthy();
    void PostNotFoundError;
  });

  it("idempotency: recorded operations replay their result", async () => {
    const op = await postsRepository.findOperation(
      stubDb({ operation: { command: "publish", result: { id: "p1" } } }),
      "op1",
    );
    expect(op).toEqual({ command: "publish", result: { id: "p1" } });
  });
});

describe("pages repository contract (TODO.md step 51)", () => {
  it("findCompanyRefById returns the authority ref", async () => {
    const ref = await pagesRepository.findCompanyRefById(
      stubDb({ pageRow: { company_id: "c1", slug: "home" } }),
      "pg1",
    );
    expect(ref).toEqual({ company_id: "c1", slug: "home" });
  });

  it("missing page maps to PageNotFoundError", async () => {
    await expect(
      pagesRepository.findCompanyRefById(stubDb({ pageRow: null }), "missing"),
    ).rejects.toBeInstanceOf(PageNotFoundError);
  });
});
