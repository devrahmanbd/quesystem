// Account shell style: a quiet personal workspace with consistent header, tabs, and resilient recovery states.
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { listMyReviewableBookings, createReview } from "@/lib/reviews.functions";
import { toast } from "sonner";
import { CustomerShell } from "@/components/customer-shell";

export const Route = createFileRoute("/_authenticated/account/reviews")({
  component: AccountReviewsPage,
  errorComponent: ({ error }) => (
    <CustomerShell>
      <section className="max-w-3xl py-4 text-destructive" role="alert">
        {error.message}
      </section>
    </CustomerShell>
  ),
  notFoundComponent: () => (
    <CustomerShell>
      <section className="max-w-3xl py-4">Not found.</section>
    </CustomerShell>
  ),
});

function AccountReviewsPage() {
  const qc = useQueryClient();
  const list = useServerFn(listMyReviewableBookings);
  const create = useServerFn(createReview);
  const { data: bookings = [] } = useQuery({ queryKey: ["my-reviewable"], queryFn: () => list() });
  const mut = useMutation({
    mutationFn: (vars: NonNullable<Parameters<typeof create>[0]>["data"]) => create({ data: vars }),
    onSuccess: () => {
      toast.success("Review posted");
      qc.invalidateQueries({ queryKey: ["my-reviewable"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  return (
    <CustomerShell>
      <section className="max-w-3xl space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Share your experience
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Leave a review</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Reviews are available after completed appointments.
          </p>
        </header>
        {bookings.length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-sm text-muted-foreground">
            No appointments are awaiting a review.
          </div>
        )}
        <ul className="space-y-4">
          {bookings.map((b) => (
            <ReviewForm
              key={b.id}
              booking={b}
              onSubmit={(v) => mut.mutate({ bookingId: b.id, companyId: b.company_id, ...v })}
            />
          ))}
        </ul>
      </section>
    </CustomerShell>
  );
}

function ReviewForm({
  booking,
  onSubmit,
}: {
  booking: Awaited<ReturnType<typeof listMyReviewableBookings>>[number];
  onSubmit: (v: { rating: number; title?: string; body?: string }) => void;
}) {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  return (
    <li className="rounded-lg border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">
            {booking.companies?.name ?? "Business"} · {booking.services?.name ?? "Service"}
          </p>
          <p className="text-xs text-muted-foreground">
            {new Date(booking.scheduled_at).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-1 text-xl">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              className={n <= rating ? "text-amber-500" : "text-muted-foreground"}
              aria-label={`${n} stars`}
            >
              ★
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <Label>Title (optional)</Label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="A short summary"
        />
        <Label>Review</Label>
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="How was your experience?"
        />
        <Button
          onClick={() => onSubmit({ rating, title: title || undefined, body: body || undefined })}
        >
          Post review
        </Button>
      </div>
    </li>
  );
}
