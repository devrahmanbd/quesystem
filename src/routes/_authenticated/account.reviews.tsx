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

export const Route = createFileRoute("/_authenticated/account/reviews")({
  component: AccountReviewsPage,
  errorComponent: ({ error }) => (
    <div className="container-editorial py-12 text-destructive">{error.message}</div>
  ),
  notFoundComponent: () => <div className="container-editorial py-12">Not found.</div>,
});

function AccountReviewsPage() {
  const qc = useQueryClient();
  const list = useServerFn(listMyReviewableBookings);
  const create = useServerFn(createReview);
  const { data: bookings = [] } = useQuery({ queryKey: ["my-reviewable"], queryFn: () => list() });
  const mut = useMutation({
    mutationFn: (vars: any) => create({ data: vars }),
    onSuccess: () => {
      toast.success("Review posted");
      qc.invalidateQueries({ queryKey: ["my-reviewable"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="container-editorial py-12 space-y-8">
      <header>
        <h1 className="font-display text-3xl">Leave a review</h1>
      </header>
      {bookings.length === 0 && (
        <p className="text-sm text-muted-foreground">No bookings awaiting a review.</p>
      )}
      <ul className="space-y-4">
        {bookings.map((b: any) => (
          <ReviewForm
            key={b.id}
            booking={b}
            onSubmit={(v) => mut.mutate({ bookingId: b.id, companyId: b.company_id, ...v })}
          />
        ))}
      </ul>
    </div>
  );
}

function ReviewForm({
  booking,
  onSubmit,
}: {
  booking: any;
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
