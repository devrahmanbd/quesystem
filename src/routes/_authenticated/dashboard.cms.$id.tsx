import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyCompany } from "@/lib/companies.functions";
import { getPostForEditor } from "@/lib/posts.functions";
import type { Json } from "@/integrations/supabase/types";
import { PostEditorShell, type PostEditorShellProps } from "@/components/editor/post-editor-shell";
import { DashboardShell } from "@/components/dashboard-shell";
import { ArrowLeft } from "@/components/icons";
import { usePermissions } from "@/hooks/use-permissions";

// The posts row carries seo as Json; the editor shell's post prop wants a
// record (or null). The shell never reads post.seo (SeoPanel loads its own
// data by entity id), so a non-object value narrows to null.
function asSeoRecord(value: Json): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}

// The payload getPostForEditor returns, in the shape PostEditorShell
// consumes. The fn's client-side return type collapses to unknown (its
// .handler(...) step in posts.functions.ts does not type-check), so the
// shape is declared here from the handler's actual return value: the posts
// row it selects (seo still raw Json, narrowed by asSeoRecord at the call
// site) plus the category/tag/author/revision data it assembles.
type EditorData = {
  post: Omit<PostEditorShellProps["post"], "seo"> & { seo: Json };
  categories: PostEditorShellProps["categories"];
  assignedCategoryIds: string[];
  tags: PostEditorShellProps["tags"];
  assignedTagIds: string[];
  authors: NonNullable<PostEditorShellProps["authors"]>;
  revisionsCount: number;
  featuredMedia: PostEditorShellProps["featuredMedia"];
  latestAutosave: PostEditorShellProps["latestAutosave"];
};

export const Route = createFileRoute("/_authenticated/dashboard/cms/$id")({
  head: () => ({
    meta: [
      { title: "Post Editor | QUE" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: PostEditorPage,
});

function PostEditorPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { has: hasPermission } = usePermissions();

  const canPublish = hasPermission("posts.publish");
  const canEditOthers = hasPermission("posts.edit_others") || hasPermission("posts.manage");

  const getCompanyFn = useServerFn(getMyCompany);
  const { data: myCompany, isLoading: isCompanyLoading } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getCompanyFn(),
  });

  const getPostFn = useServerFn(getPostForEditor);
  const {
    data: editorData,
    isLoading: isPostLoading,
    error,
  } = useQuery({
    queryKey: ["post-editor", id, myCompany?.id],
    queryFn: async (): Promise<EditorData | null> => {
      if (!myCompany?.id) return null;
      // The awaited value is the handler's return described by EditorData;
      // the assertion is needed only because the fn's inferred client
      // return type is unknown (see the EditorData note above).
      const result: unknown = await getPostFn({
        data: {
          companyId: myCompany.id,
          postId: id,
        },
      });
      return result as EditorData;
    },
    enabled: Boolean(myCompany?.id && id),
  });

  if (isCompanyLoading || isPostLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-muted-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs font-mono">Loading post editor…</p>
        </div>
      </div>
    );
  }

  if (error || !editorData || !editorData.post) {
    return (
      <DashboardShell>
        <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center space-y-4 my-16">
          <h2 className="font-display text-lg font-bold text-foreground">Post Not Found</h2>
          <p className="text-xs text-muted-foreground">
            This post may have been deleted, or you do not have permission to edit content in this
            workspace.
          </p>
          <button
            type="button"
            onClick={() => void navigate({ to: "/dashboard/cms" })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Posts
          </button>
        </div>
      </DashboardShell>
    );
  }

  return (
    <PostEditorShell
      post={{ ...editorData.post, seo: asSeoRecord(editorData.post.seo) }}
      categories={editorData.categories}
      assignedCategoryIds={editorData.assignedCategoryIds}
      tags={editorData.tags}
      assignedTagIds={editorData.assignedTagIds}
      authors={editorData.authors || []}
      revisionsCount={editorData.revisionsCount || 0}
      featuredMedia={editorData.featuredMedia}
      latestAutosave={editorData.latestAutosave}
      companySlug={myCompany?.slug || "my-org"}
      canPublish={canPublish}
      canEditOthers={canEditOthers}
      onBack={() => void navigate({ to: "/dashboard/cms" })}
    />
  );
}
