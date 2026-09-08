import { useState } from "react";
import { QueIcon } from "@/components/icon";

/**
 * Step 130: "Save as template" modal (owner/admin capability).
 * Allows promoting the current page tree into the company template library with name, category, and description.
 */
export function SaveAsTemplateModal({
  open,
  defaultName = "My Custom Template",
  onClose,
  onSave,
  isSaving = false,
}: {
  open: boolean;
  defaultName?: string;
  onClose: () => void;
  onSave: (data: { name: string; category: string; description: string }) => Promise<void>;
  isSaving?: boolean;
}) {
  const [name, setName] = useState(defaultName);
  const [category, setCategory] = useState("custom");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Template name is required.");
      return;
    }
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        category: category.trim() || "custom",
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save template.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-as-template-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="relative w-full max-w-md rounded-xl border border-border bg-background p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-2">
            <QueIcon name="layout-panel-top" size={18} className="text-primary" />
            <h3 id="save-as-template-title" className="text-base font-semibold text-foreground">
              Save as Template
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <QueIcon name="close" size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="tpl-name" className="block text-xs font-medium text-foreground">
              Template Name <span className="text-destructive">*</span>
            </label>
            <input
              id="tpl-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Modern Studio Landing"
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
          </div>

          <div>
            <label htmlFor="tpl-cat" className="block text-xs font-medium text-foreground">
              Category
            </label>
            <select
              id="tpl-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            >
              <option value="custom">Custom</option>
              <option value="home">Home / Landing</option>
              <option value="about">About Us</option>
              <option value="services">Services & Pricing</option>
              <option value="contact">Contact & Location</option>
              <option value="coming-soon">Coming Soon / Teaser</option>
            </select>
          </div>

          <div>
            <label htmlFor="tpl-desc" className="block text-xs font-medium text-foreground">
              Description (optional)
            </label>
            <textarea
              id="tpl-desc"
              rows={3}
              maxLength={250}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of this template's intent and layout..."
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
            <p className="mt-1 text-right text-[10px] text-muted-foreground">
              {description.length}/250
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Save Template"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
