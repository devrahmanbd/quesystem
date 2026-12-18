/** Wave 2 extraction from root.tsx (behaviour preserved): testimonials panel. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  listAllTestimonials,
  upsertTestimonial,
  deleteTestimonial,
} from "@/lib/testimonials.functions";

export function TestimonialsPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAllTestimonials);
  const upsertFn = useServerFn(upsertTestimonial);
  const deleteFn = useServerFn(deleteTestimonial);
  const { data: items = [] } = useQuery({
    queryKey: ["admin-testimonials"],
    queryFn: () => listFn(),
  });

  const save = useMutation({
    mutationFn: (data: NonNullable<Parameters<typeof upsertFn>[0]>["data"]) => upsertFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-testimonials"] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-testimonials"] }),
  });

  const [draft, setDraft] = useState({
    quote: "",
    author_name: "",
    author_role: "",
    author_avatar_url: "",
    rating: 5,
    is_published: true,
    sort_order: 0,
  });

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 font-medium">Add testimonial</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
            placeholder="Quote"
            value={draft.quote}
            onChange={(e) => setDraft({ ...draft, quote: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Author name"
            value={draft.author_name}
            onChange={(e) => setDraft({ ...draft, author_name: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Author role (e.g. Owner, Halo Studio)"
            value={draft.author_role}
            onChange={(e) => setDraft({ ...draft, author_role: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Avatar URL (optional)"
            value={draft.author_avatar_url}
            onChange={(e) => setDraft({ ...draft, author_avatar_url: e.target.value })}
          />
          <div className="flex items-center gap-3">
            <label className="text-xs text-muted-foreground">Rating</label>
            <input
              type="number"
              min={1}
              max={5}
              className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
              value={draft.rating}
              onChange={(e) => setDraft({ ...draft, rating: Number(e.target.value) })}
            />
            <label className="text-xs text-muted-foreground">Order</label>
            <input
              type="number"
              className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
              value={draft.sort_order}
              onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) })}
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={draft.is_published}
                onChange={(e) => setDraft({ ...draft, is_published: e.target.checked })}
              />
              Published
            </label>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            onClick={() => {
              if (!draft.quote || !draft.author_name) return;
              save.mutate(draft);
              setDraft({
                quote: "",
                author_name: "",
                author_role: "",
                author_avatar_url: "",
                rating: 5,
                is_published: true,
                sort_order: 0,
              });
            }}
            disabled={save.isPending}
            className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            {save.isPending ? "Saving…" : "Add"}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((it) => (
          <div key={it.id} className="rounded-xl border border-border bg-card p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <textarea
                className="rounded border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
                rows={2}
                defaultValue={it.quote}
                onBlur={(e) => save.mutate({ ...it, quote: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                defaultValue={it.author_name}
                onBlur={(e) => save.mutate({ ...it, author_name: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                defaultValue={it.author_role ?? ""}
                onBlur={(e) => save.mutate({ ...it, author_role: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                placeholder="Avatar URL"
                defaultValue={it.author_avatar_url ?? ""}
                onBlur={(e) => save.mutate({ ...it, author_avatar_url: e.target.value })}
              />
              <div className="flex items-center gap-3 sm:col-span-2">
                <label className="text-xs text-muted-foreground">Rating</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
                  defaultValue={it.rating}
                  onBlur={(e) => save.mutate({ ...it, rating: Number(e.target.value) })}
                />
                <label className="text-xs text-muted-foreground">Order</label>
                <input
                  type="number"
                  className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
                  defaultValue={it.sort_order}
                  onBlur={(e) => save.mutate({ ...it, sort_order: Number(e.target.value) })}
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    defaultChecked={it.is_published}
                    onChange={(e) => save.mutate({ ...it, is_published: e.target.checked })}
                  />
                  Published
                </label>
                <button
                  onClick={() => {
                    if (confirm("Delete this testimonial?")) remove.mutate(it.id);
                  }}
                  className="ml-auto rounded border border-border px-3 py-1.5 text-xs text-destructive"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No testimonials yet.
          </div>
        )}
      </div>
    </div>
  );
}
