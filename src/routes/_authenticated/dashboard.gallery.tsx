// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "@/components/icons";
import {
  listMyGallery,
  upsertMyGalleryItem,
  deleteMyGalleryItem,
  signMediaPaths,
} from "@/lib/gallery.functions";
import { getMyCompany } from "@/lib/companies.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/gallery")({
  component: Gallery,
});

function Gallery() {
  const list = useServerFn(listMyGallery);
  const upsert = useServerFn(upsertMyGalleryItem);
  const del = useServerFn(deleteMyGalleryItem);
  const sign = useServerFn(signMediaPaths);
  const getMine = useServerFn(getMyCompany);
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["my-gallery"],
    queryFn: () => list(),
  });
  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });

  const [signedMap, setSignedMap] = useState<Record<string, string>>({});
  useEffect(() => {
    const paths = rows
      .map((r: any) => r.image_url)
      .filter((p: string) => p && !/^https?:/i.test(p));
    if (paths.length)
      sign({ data: { paths } })
        .then(setSignedMap)
        .catch(() => {});
  }, [rows, sign]);

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["my-gallery"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function onPick(file: File) {
    if (!company) return;
    const ext = file.name.split(".").pop() || "jpg";
    const path = `companies/${company.id}/gallery-${Date.now()}.${ext}`;
    const up = await supabase.storage
      .from("media")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) {
      toast.error(up.error.message);
      return;
    }
    try {
      await upsert({
        data: { image_url: path, sort_order: rows.length, title: null, caption: null },
      });
      toast.success("Photo added");
      qc.invalidateQueries({ queryKey: ["my-gallery"] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border-2 border-dashed border-border bg-card p-8 text-center">
        <p className="text-sm text-muted-foreground mb-3">
          Upload photos for your public page gallery.
        </p>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPick(f);
          }}
        />
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r: any) => {
            const src = /^https?:/i.test(r.image_url) ? r.image_url : signedMap[r.image_url];
            return (
              <div
                key={r.id}
                className="group relative overflow-hidden rounded-xl border border-border bg-card"
              >
                {src ? (
                  <img
                    src={src}
                    alt={r.title ?? ""}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] w-full bg-muted" />
                )}
                <button
                  onClick={() => {
                    if (confirm("Remove this photo?")) remove.mutate(r.id);
                  }}
                  className="absolute right-2 top-2 rounded-md bg-background/90 p-1.5 text-destructive opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
