import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { X, Clock, CheckCircle2, ArrowRight } from "@/components/icons";
import { History, RotateCcw, FileCode, GitCompare } from "./editor-glyphs";
import { listPostRevisions, getPostRevision, revertPostRevision } from "@/lib/posts.functions";

export interface PostRevisionsDialogProps {
  isOpen: boolean;
  postId: string;
  companyId: string;
  currentTitle: string;
  currentContentHtml: string;
  currentSlug: string;
  onRestore: (revertedPost: any) => void;
  onClose: () => void;
  canRestore?: boolean;
}

// Simple line-based diff generator for clean visual display
export function computeTextDiff(
  oldText: string,
  newText: string,
): Array<{ type: "same" | "add" | "remove"; line: string }> {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const diff: Array<{ type: "same" | "add" | "remove"; line: string }> = [];

  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    const o = oldLines[i];
    const n = newLines[i];

    if (o === n) {
      if (o !== undefined) diff.push({ type: "same", line: o });
    } else {
      if (o !== undefined) diff.push({ type: "remove", line: o });
      if (n !== undefined) diff.push({ type: "add", line: n });
    }
  }

  return diff;
}

export function PostRevisionsDialog({
  isOpen,
  postId,
  companyId,
  currentTitle,
  currentContentHtml,
  currentSlug,
  onRestore,
  onClose,
  canRestore = true,
}: PostRevisionsDialogProps) {
  const qc = useQueryClient();
  const listRevisionsFn = useServerFn(listPostRevisions);
  const getRevisionFn = useServerFn(getPostRevision);
  const revertRevisionFn = useServerFn(revertPostRevision);

  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);
  const [armedRestoreId, setArmedRestoreId] = useState<string | null>(null);

  // List revisions
  const { data: revisions, isLoading: isLoadingList } = useQuery({
    queryKey: ["post-revisions", postId],
    queryFn: () => listRevisionsFn({ data: { postId, companyId } }),
    enabled: isOpen,
  });

  // Set default selected revision
  const effectiveRevisionId = selectedRevisionId || revisions?.[0]?.id || null;

  // Fetch content of selected revision
  const { data: selectedRevision, isLoading: isLoadingContent } = useQuery({
    queryKey: ["post-revision-content", postId, effectiveRevisionId],
    queryFn: () =>
      effectiveRevisionId
        ? getRevisionFn({ data: { postId, revisionId: effectiveRevisionId, companyId } })
        : null,
    enabled: Boolean(isOpen && effectiveRevisionId),
  });

  // Revert revision mutation (Step 155)
  const revertMutation = useMutation({
    mutationFn: async (revId: string) => {
      return revertRevisionFn({
        data: {
          postId,
          revisionId: revId,
          companyId,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: (updatedPost: any) => {
      toast.success(`Restored to version ${selectedRevision?.version_no ?? ""}`);
      setArmedRestoreId(null);
      void qc.invalidateQueries({ queryKey: ["post-revisions", postId] });
      void qc.invalidateQueries({ queryKey: ["post-editor", postId] });
      onRestore(updatedPost);
      onClose();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to restore revision");
      setArmedRestoreId(null);
    },
  });

  // Extract snapshot fields
  const snapshotData = useMemo(() => {
    if (!selectedRevision?.snapshot) return null;
    const snap = selectedRevision.snapshot as Record<string, unknown>;
    const title = typeof snap.title === "string" ? snap.title : "";
    const html = typeof snap.content_text === "string" ? snap.content_text : "";
    return {
      title,
      html,
      baseStatus: snap.base_status || "draft",
    };
  }, [selectedRevision]);

  // Compute text diff between selected revision and current document
  const diffLines = useMemo(() => {
    if (!snapshotData) return [];
    // Convert HTML to simple line breaks for readable diffing
    const oldReadable = snapshotData.html.replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "");
    const currentReadable = currentContentHtml.replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "");
    return computeTextDiff(oldReadable, currentReadable);
  }, [snapshotData, currentContentHtml]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-bold text-foreground">
              Post Revisions — {currentTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Body: Left Column (Revisions List) + Right Column (Diff Viewer) */}
        <div className="flex flex-1 overflow-hidden divide-x divide-border">
          {/* Left Column: Revision timeline */}
          <div className="w-80 shrink-0 overflow-y-auto p-4 space-y-2">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Timeline ({revisions?.length ?? 0} versions)
            </div>

            {isLoadingList ? (
              <p className="text-xs text-muted-foreground py-4 text-center">Loading revisions…</p>
            ) : (revisions ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No past revisions yet.
              </p>
            ) : (
              (revisions ?? []).map((rev) => {
                const isSelected = rev.id === effectiveRevisionId;
                return (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => {
                      setSelectedRevisionId(rev.id);
                      setArmedRestoreId(null);
                    }}
                    className={`flex w-full flex-col gap-1 rounded-xl p-3 text-left transition-colors border ${
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-border/60 hover:border-border hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-foreground">
                        v{rev.version_no}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          rev.is_autosave
                            ? "bg-muted text-muted-foreground"
                            : "bg-primary/20 text-primary border border-primary/30"
                        }`}
                      >
                        {rev.is_autosave ? "Autosave" : rev.reason || "Manual save"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(rev.created_at).toLocaleString()}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Column: Diff & Restore Inspector */}
          <div className="flex flex-1 flex-col overflow-hidden bg-background">
            {isLoadingContent ? (
              <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                Loading revision content…
              </div>
            ) : !selectedRevision || !snapshotData ? (
              <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                Select a revision to compare and restore.
              </div>
            ) : (
              <>
                {/* Diff Viewer Top Bar */}
                <div className="flex items-center justify-between border-b border-border bg-card/60 px-6 py-3">
                  <div className="flex items-center gap-2">
                    <GitCompare className="h-4 w-4 text-primary" />
                    <span className="text-xs font-semibold text-foreground">
                      Comparing: v{selectedRevision.version_no} → Current Post
                    </span>
                  </div>

                  {/* Two-step confirm restore button (Step 155) */}
                  {canRestore && (
                    <div className="flex items-center gap-2">
                      {armedRestoreId === selectedRevision.id ? (
                        <div className="flex items-center gap-1.5 animate-in fade-in">
                          <span className="text-xs text-amber-400 font-medium">
                            Overwrite current editor content?
                          </span>
                          <button
                            type="button"
                            onClick={() => revertMutation.mutate(selectedRevision.id)}
                            disabled={revertMutation.isPending}
                            className="rounded-lg bg-destructive px-3 py-1 text-xs font-bold text-destructive-foreground hover:opacity-90"
                          >
                            {revertMutation.isPending ? "Restoring…" : "Confirm Restore"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setArmedRestoreId(null)}
                            className="rounded px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setArmedRestoreId(selectedRevision.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 transition-all"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore this version
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Diff Comparison Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4 font-mono text-xs">
                  {/* Title Diff */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-sans font-bold text-muted-foreground uppercase">
                      Title
                    </div>
                    {snapshotData.title !== currentTitle ? (
                      <div className="space-y-0.5 rounded border border-border p-2 bg-muted/20">
                        <div className="bg-destructive/10 text-destructive px-1 rounded line-through">
                          - {snapshotData.title}
                        </div>
                        <div className="bg-emerald-500/10 text-emerald-400 px-1 rounded">
                          + {currentTitle}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded border border-border p-2 text-muted-foreground">
                        {currentTitle} (unchanged)
                      </div>
                    )}
                  </div>

                  {/* Content Diff Lines */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-sans font-bold text-muted-foreground uppercase">
                      Content Changes
                    </div>
                    <div className="rounded-lg border border-border bg-card p-3 max-h-96 overflow-y-auto space-y-0.5">
                      {diffLines.length === 0 ? (
                        <p className="text-muted-foreground font-sans text-xs">
                          Content is identical.
                        </p>
                      ) : (
                        diffLines.map((line, idx) => (
                          <div
                            key={idx}
                            className={`px-2 py-0.5 rounded ${
                              line.type === "add"
                                ? "bg-emerald-500/10 text-emerald-400 font-semibold"
                                : line.type === "remove"
                                  ? "bg-destructive/10 text-destructive line-through"
                                  : "text-muted-foreground"
                            }`}
                          >
                            <span className="select-none opacity-50 mr-2">
                              {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
                            </span>
                            {line.line || " "}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
