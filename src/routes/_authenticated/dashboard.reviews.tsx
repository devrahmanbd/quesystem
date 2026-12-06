import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getMyCompany } from "@/lib/companies.functions";
import { listCompanyReviews, updateReview } from "@/lib/reviews.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/reviews")({
  component: ReviewsPage,
  errorComponent: ({ error }) => (
    <DashboardShell>
      <p className="text-destructive">{error.message}</p>
    </DashboardShell>
  ),
  notFoundComponent: () => (
    <DashboardShell>
      <p>Not found.</p>
    </DashboardShell>
  ),
});

function Stars({ n }: { n: number }) {
  return (
    <span className="text-amber-500" aria-label={`${n} stars`}>
      {"★".repeat(n)}
      <span className="text-muted-foreground">{"★".repeat(5 - n)}</span>
    </span>
  );
}

function ReviewsPage() {
  const getCompany = useServerFn(getMyCompany);
  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => getCompany() });
  if (!company)
    return (
      <DashboardShell>
        <p>Create a business first.</p>
      </DashboardShell>
    );
  return (
    <DashboardShell>
      <Manager companyId={company.id} />
    </DashboardShell>
  );
}

function Manager({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listCompanyReviews);
  const upd = useServerFn(updateReview);
  const { data: rows = [] } = useQuery({
    queryKey: ["company-reviews", companyId],
    queryFn: () => list({ data: { companyId } }),
  });
  const mut = useMutation({
    mutationFn: (vars: { id: string; ownerReply?: string | null; isPublished?: boolean }) =>
      upd({ data: vars }),
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["company-reviews", companyId] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const avg = rows.length
    ? (rows.reduce((s: number, r) => s + r.rating, 0) / rows.length).toFixed(1)
    : "—";

  return (
    <div className="space-y-8">
      <header className="flex items-baseline gap-6">
        <h1 className="font-display text-3xl">Reviews</h1>
        <p className="text-sm text-muted-foreground">
          {rows.length} total · avg {avg}
        </p>
      </header>
      <div className="space-y-4">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet.</p>}
        {rows.map((r) => (
          <ReviewCard key={r.id} review={r} onUpdate={(v) => mut.mutate({ id: r.id, ...v })} />
        ))}
      </div>
    </div>
  );
}

function ReviewCard({
  review,
  onUpdate,
}: {
  review: Awaited<ReturnType<typeof listCompanyReviews>>[number];
  onUpdate: (v: { ownerReply?: string | null; isPublished?: boolean }) => void;
}) {
  const [reply, setReply] = useState(review.owner_reply ?? "");
  return (
    <article className="rounded-lg border p-4 space-y-3">
      <header className="flex items-center justify-between">
        <div>
          <Stars n={review.rating} />
          {review.title && <span className="ml-3 font-medium">{review.title}</span>}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{new Date(review.created_at).toLocaleDateString()}</span>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={review.is_published}
              onChange={(e) => onUpdate({ isPublished: e.target.checked })}
            />
            Published
          </label>
        </div>
      </header>
      {review.body && <p className="text-sm">{review.body}</p>}
      <div className="rounded-md bg-muted/40 p-3 space-y-2">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Owner reply</p>
        <Textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Thank the customer or address feedback…"
          rows={2}
        />
        <div className="flex gap-2">
          <Button size="sm" onClick={() => onUpdate({ ownerReply: reply || null })}>
            Save reply
          </Button>
          {review.owner_reply && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setReply("");
                onUpdate({ ownerReply: null });
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
