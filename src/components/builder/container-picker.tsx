import { useState } from "react";
import { QueIcon } from "@/components/icon";
import { STRUCTURE_PRESETS, type StructurePreset } from "@/cms/builder/tree-ops";

/**
 * §U4 container creation layout picker (TODO.md step 85).
 *
 * Step 1: "Which layout would you like to use?" → Flexbox vs Grid choice.
 * Step 2: "Select your structure" — 12 SVG preset grid with Back / Close.
 *
 * On confirm emits { preset } to the caller; the caller generates fresh IDs
 * and calls addSectionWithLayout.
 */

type Step = "layout" | "structure";
type LayoutChoice = "flex" | "grid";

export function ContainerPicker({
  onConfirm,
  onClose,
}: {
  onConfirm: (preset: StructurePreset) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("layout");
  const [layout, setLayout] = useState<LayoutChoice>("flex");

  const filteredPresets = STRUCTURE_PRESETS.filter((p) => p.layout === layout);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step === "layout" ? "Choose layout type" : "Select container structure"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            {step === "structure" && (
              <button
                type="button"
                onClick={() => setStep("layout")}
                aria-label="Back to layout choice"
                className="rounded p-1 hover:bg-accent"
              >
                <QueIcon name="chevron-left" size={16} />
              </button>
            )}
            <h2 className="text-sm font-semibold">
              {step === "layout"
                ? "Which layout would you like to use?"
                : "Select your structure"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close container picker"
            className="rounded p-1 hover:bg-accent"
          >
            <QueIcon name="close" size={16} />
          </button>
        </div>

        {/* Step 1: Layout choice */}
        {step === "layout" && (
          <div className="p-5">
            <div className="grid grid-cols-2 gap-3">
              <LayoutCard
                title="Flexbox"
                description="Row-based, automatic shrink/grow"
                icon="layout-panel-left"
                selected={layout === "flex"}
                onClick={() => setLayout("flex")}
              />
              <LayoutCard
                title="Grid"
                description="Explicit row and column tracks"
                icon="layout-grid"
                selected={layout === "grid"}
                onClick={() => setLayout("grid")}
              />
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setStep("structure")}
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Structure preset grid */}
        {step === "structure" && (
          <div className="p-5">
            <div
              className="grid grid-cols-3 gap-2"
              role="listbox"
              aria-label="Structure presets"
            >
              {filteredPresets.map((preset) => (
                <PresetCard
                  key={preset.id}
                  preset={preset}
                  onClick={() => onConfirm(preset)}
                />
              ))}
              {/* If layout=grid has fewer presets, pad to align grid */}
              {filteredPresets.length < 3 && (
                <div className="col-span-3 py-2 text-center text-xs text-muted-foreground">
                  More grid presets land with Phase F multi-row layouts.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LayoutCard({
  title,
  description,
  icon,
  selected,
  onClick,
}: {
  title: string;
  description: string;
  icon: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onClick}
      className={`flex flex-col items-center gap-2 rounded-lg border p-4 text-left transition-colors ${
        selected
          ? "border-primary bg-primary/5 text-foreground"
          : "border-border hover:border-primary/40 hover:bg-accent"
      }`}
    >
      <QueIcon name={icon as any} size={24} className={selected ? "text-primary" : "text-muted-foreground"} />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </button>
  );
}

function PresetCard({
  preset,
  onClick,
}: {
  preset: StructurePreset;
  onClick: () => void;
}) {
  const total = preset.widths.reduce((s, w) => s + w, 0);

  return (
    <button
      type="button"
      role="option"
      aria-label={preset.label}
      onClick={onClick}
      className="group flex flex-col items-center gap-2 rounded-lg border border-border p-3 hover:border-primary hover:bg-accent"
    >
      {/* SVG column layout preview */}
      <svg
        viewBox="0 0 120 60"
        aria-hidden
        className="h-12 w-full text-muted-foreground group-hover:text-primary"
      >
        {preset.widths.map((w, i) => {
          const x = preset.widths.slice(0, i).reduce((s, pw) => s + (pw / total) * 116, 2);
          const width = (w / total) * 116 - 2;
          return (
            <rect
              key={i}
              x={x}
              y={4}
              width={Math.max(width, 2)}
              height={52}
              rx={3}
              fill="currentColor"
              opacity={0.2}
              stroke="currentColor"
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
      <span className="text-xs text-muted-foreground group-hover:text-foreground">{preset.label}</span>
    </button>
  );
}
