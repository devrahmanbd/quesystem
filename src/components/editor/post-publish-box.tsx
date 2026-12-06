import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Clock,
  Globe,
  Lock,
  User,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Send,
  X,
} from "@/components/icons";
import { EyeOff, Pin, History } from "./editor-glyphs";

export interface PostPublishBoxProps {
  status: string;
  visibility: "public" | "unlisted" | "private";
  onVisibilityChange: (visibility: "public" | "unlisted" | "private") => void;
  isSticky: boolean;
  onStickyChange: (isSticky: boolean) => void;
  scheduledFor: string | null;
  onSchedule: (dateTime: string) => Promise<void>;
  onCancelSchedule: () => Promise<void>;
  authorId: string | null;
  authors: Array<{ id: string; name: string; role: string }>;
  onAuthorChange: (authorId: string) => void;
  revisionsCount: number;
  onOpenRevisions: () => void;
  onPublishNow: () => Promise<void>;
  onRevertToDraft: () => Promise<void>;
  onMoveToTrash: () => Promise<void>;
  canPublish?: boolean;
  canEditOthers?: boolean;
  companyTimezone?: string;
  isSaving?: boolean;
}

export function PostPublishBox({
  status,
  visibility,
  onVisibilityChange,
  isSticky,
  onStickyChange,
  scheduledFor,
  onSchedule,
  onCancelSchedule,
  authorId,
  authors,
  onAuthorChange,
  revisionsCount,
  onOpenRevisions,
  onPublishNow,
  onRevertToDraft,
  onMoveToTrash,
  canPublish = true,
  canEditOthers = false,
  companyTimezone = "UTC",
  isSaving = false,
}: PostPublishBoxProps) {
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [showConfirmPublishModal, setShowConfirmPublishModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isPublished = status === "published";
  const isScheduled = status === "scheduled" && scheduledFor;

  const currentAuthor = useMemo(() => {
    return (
      authors.find((a) => a.id === authorId) || {
        id: authorId || "",
        name: "Current User",
        role: "author",
      }
    );
  }, [authorId, authors]);

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleDateTime) {
      toast.error("Please pick a future date and time.");
      return;
    }

    const targetDate = new Date(scheduleDateTime);
    if (isNaN(targetDate.getTime()) || targetDate.getTime() <= Date.now() + 60000) {
      toast.error("Scheduled date must be at least 1 minute in the future.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSchedule(targetDate.toISOString());
      setShowScheduleForm(false);
      toast.success(`Post scheduled for ${targetDate.toLocaleString()}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message || "Failed to schedule post" : "Failed to schedule post",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePublishClick = async () => {
    setIsSubmitting(true);
    try {
      await onPublishNow();
      setShowConfirmPublishModal(false);
      toast.success("Post published successfully!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message || "Failed to publish post" : "Failed to publish post",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 text-xs shadow-sm">
      {/* Box Header: Status Title + Revision Count */}
      <div className="flex items-center justify-between border-b border-border pb-3">
        <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
          Publish & Workflow (§U3)
        </h3>
        {/* Step 154: Revision history entry point */}
        <button
          type="button"
          onClick={onOpenRevisions}
          className="inline-flex items-center gap-1 rounded bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          title="Open revision history"
        >
          <History className="h-3 w-3 text-primary" />
          <span>
            {revisionsCount} {revisionsCount === 1 ? "Revision" : "Revisions"}
          </span>
        </button>
      </div>

      {/* Status Row */}
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground">Status:</span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
            isPublished
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
              : isScheduled
                ? "bg-sky-500/10 text-sky-400 border border-sky-500/30"
                : "bg-muted text-muted-foreground border border-border"
          }`}
        >
          {status}
        </span>
      </div>

      {/* Visibility Setting (Step 150) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Visibility:</span>
          <div className="flex items-center gap-1">
            {visibility === "public" ? (
              <Globe className="h-3 w-3 text-emerald-400" />
            ) : visibility === "unlisted" ? (
              <EyeOff className="h-3 w-3 text-amber-400" />
            ) : (
              <Lock className="h-3 w-3 text-sky-400" />
            )}
            <select
              value={visibility}
              onChange={(e) =>
                onVisibilityChange(e.target.value as "public" | "unlisted" | "private")
              }
              className="rounded border border-border bg-background px-1.5 py-0.5 text-xs text-foreground font-medium"
            >
              <option value="public">Public</option>
              <option value="unlisted">Unlisted (via link)</option>
              <option value="private">Private (team only)</option>
            </select>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground">
          {visibility === "public"
            ? "Visible to anyone on your blog and search engines."
            : visibility === "unlisted"
              ? "Accessible only via direct link; hidden from blog listings."
              : "Restricted to authorized team members."}
        </p>
      </div>

      {/* Sticky Post Toggle (Step 150) */}
      <div className="flex items-center justify-between py-1 border-t border-border/50">
        <label
          htmlFor="sticky-post-checkbox"
          className="flex items-center gap-1.5 text-muted-foreground cursor-pointer select-none"
        >
          <Pin className={`h-3.5 w-3.5 ${isSticky ? "text-primary" : "text-muted-foreground"}`} />
          <span>Stick to top of blog</span>
        </label>
        <input
          id="sticky-post-checkbox"
          type="checkbox"
          checked={isSticky}
          onChange={(e) => onStickyChange(e.target.checked)}
          className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
        />
      </div>

      {/* Schedule Picker (Step 150) */}
      <div className="space-y-1.5 border-t border-border/50 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Schedule:</span>
          {isScheduled ? (
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-sky-400 text-[11px]">
                {new Date(scheduledFor!).toLocaleDateString()}
              </span>
              <button
                type="button"
                onClick={() => onCancelSchedule()}
                className="text-[10px] text-destructive hover:underline"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowScheduleForm(!showScheduleForm)}
              className="text-primary hover:underline text-[11px] font-medium"
            >
              {showScheduleForm ? "Close" : "Schedule…"}
            </button>
          )}
        </div>

        {showScheduleForm && !isScheduled && (
          <form
            onSubmit={handleScheduleSubmit}
            className="space-y-2 rounded-lg bg-muted/30 p-2.5 border border-border mt-1"
          >
            <div className="text-[10px] text-muted-foreground">
              Timezone: <span className="font-mono text-foreground">{companyTimezone}</span>
            </div>
            <input
              type="datetime-local"
              value={scheduleDateTime}
              onChange={(e) => setScheduleDateTime(e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground"
              required
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded bg-sky-500 px-2 py-1 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
            >
              {isSubmitting ? "Scheduling…" : "Set Schedule"}
            </button>
          </form>
        )}
      </div>

      {/* Author Override (Step 154) */}
      <div className="space-y-1 border-t border-border/50 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Author:</span>
          {canEditOthers && authors.length > 0 ? (
            <select
              value={authorId || ""}
              onChange={(e) => onAuthorChange(e.target.value)}
              className="rounded border border-border bg-background px-1.5 py-0.5 text-xs text-foreground"
            >
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.role})
                </option>
              ))}
            </select>
          ) : (
            <span className="font-medium text-foreground flex items-center gap-1">
              <User className="h-3 w-3 text-muted-foreground" />
              {currentAuthor.name}
            </span>
          )}
        </div>
      </div>

      {/* Primary Action Buttons (Publish / Two-stage flow) */}
      <div className="space-y-2 pt-2 border-t border-border">
        {!isPublished ? (
          canPublish ? (
            <button
              type="button"
              onClick={() => setShowConfirmPublishModal(true)}
              disabled={isSaving || isSubmitting}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-white shadow hover:bg-emerald-600 disabled:opacity-50 transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              Publish Post…
            </button>
          ) : (
            <p className="text-[11px] text-muted-foreground italic text-center">
              Requires publisher approval to publish.
            </p>
          )
        ) : (
          <button
            type="button"
            onClick={() => onRevertToDraft()}
            disabled={isSaving || isSubmitting}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors"
          >
            Revert to Draft
          </button>
        )}

        {/* Move to Trash Button */}
        <button
          type="button"
          onClick={() => {
            if (confirm("Move this post to trash? It can be restored for 30 days.")) {
              void onMoveToTrash();
            }
          }}
          className="w-full rounded border border-destructive/30 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors text-center"
        >
          Move to Trash
        </button>
      </div>

      {/* Two-Stage Publish Confirmation Modal */}
      {showConfirmPublishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-sm font-bold text-foreground">
                  Ready to publish?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmPublishModal(false)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-muted-foreground">
              <div className="flex justify-between py-1 border-b border-border/50">
                <span>Visibility:</span>
                <span className="font-semibold text-foreground capitalize">{visibility}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span>Publish date:</span>
                <span className="font-semibold text-foreground">
                  {isScheduled ? new Date(scheduledFor!).toLocaleString() : "Immediately"}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/50">
                <span>Author:</span>
                <span className="font-semibold text-foreground">{currentAuthor.name}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmPublishModal(false)}
                className="flex-1 rounded-lg border border-border py-2 text-xs font-medium text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePublishClick}
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-white shadow hover:bg-emerald-600 disabled:opacity-50"
              >
                {isSubmitting ? "Publishing…" : "Confirm & Publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
