// @ts-nocheck
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { getBuilderDocument, saveBuilderDocument, getBuilderQuota } from "@/lib/builder.functions";
import { listForms } from "@/lib/forms-builder.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/builder/$id")({
  component: BuilderEditor,
});

// ---------- Widget schema ----------
type Block =
  // Basic
  | { id: string; type: "heading"; text: string; level?: 1 | 2 | 3 }
  | { id: string; type: "text"; text: string }
  | { id: string; type: "image"; src: string; alt?: string; href?: string }
  | { id: string; type: "button"; label: string; href: string; variant?: "primary" | "outline" }
  | { id: string; type: "divider" }
  | { id: string; type: "spacer"; height?: number }
  | { id: string; type: "video"; url: string; caption?: string }
  | { id: string; type: "html"; html: string }
  // Forms / capture
  | { id: string; type: "newsletter"; title?: string; cta?: string }
  | { id: string; type: "lead_form"; formId?: string; title?: string }
  | { id: string; type: "signup"; title?: string }
  | { id: string; type: "login"; title?: string }
  // Content widgets
  | { id: string; type: "faq"; items: { q: string; a: string }[] }
  | {
      id: string;
      type: "testimonial";
      quote: string;
      author: string;
      role?: string;
      rating?: number;
    }
  | {
      id: string;
      type: "social_review";
      provider: "google" | "trustpilot" | "yelp";
      url: string;
      rating?: number;
      text?: string;
      author?: string;
    }
  | {
      id: string;
      type: "archive";
      source: "blog" | "services" | "events";
      limit?: number;
      title?: string;
    }
  // Location / contact
  | {
      id: string;
      type: "map";
      branches: { label: string; address: string; lat?: number; lng?: number }[];
    }
  | { id: string; type: "social_links"; links: { network: string; url: string }[] }
  // Layout
  | {
      id: string;
      type: "footer";
      columns: { heading: string; links: { label: string; href: string }[] }[];
    }
  | { id: string; type: "copyright"; text: string }
  // Page-level controls
  | { id: string; type: "custom_css"; css: string }
  | { id: string; type: "disable_context_menu"; enabled: boolean }
  | { id: string; type: "shortcode"; code: string };

type Tree = { sections: Block[] };
const uid = () => Math.random().toString(36).slice(2, 10);

type PaletteItem = { label: string; make: () => Block; tier?: "free" | "pro" };
const PALETTE: { group: string; items: PaletteItem[] }[] = [
  {
    group: "Basic",
    items: [
      {
        label: "Heading",
        make: () => ({ id: uid(), type: "heading", text: "New heading", level: 2 }),
      },
      {
        label: "Text block",
        make: () => ({ id: uid(), type: "text", text: "Edit this paragraph…" }),
      },
      { label: "Image", make: () => ({ id: uid(), type: "image", src: "", alt: "" }) },
      {
        label: "Button",
        make: () => ({
          id: uid(),
          type: "button",
          label: "Click me",
          href: "#",
          variant: "primary",
        }),
      },
      { label: "Divider", make: () => ({ id: uid(), type: "divider" }) },
      { label: "Spacer", make: () => ({ id: uid(), type: "spacer", height: 32 }) },
      { label: "Video embed", make: () => ({ id: uid(), type: "video", url: "" }), tier: "pro" },
      {
        label: "Custom HTML",
        make: () => ({ id: uid(), type: "html", html: "<div></div>" }),
        tier: "pro",
      },
    ],
  },
  {
    group: "Forms & Auth",
    items: [
      {
        label: "Newsletter signup",
        make: () => ({
          id: uid(),
          type: "newsletter",
          title: "Join our newsletter",
          cta: "Subscribe",
        }),
      },
      { label: "Lead form", make: () => ({ id: uid(), type: "lead_form", title: "Get in touch" }) },
      {
        label: "Tenant sign up",
        make: () => ({ id: uid(), type: "signup", title: "Create your account" }),
        tier: "pro",
      },
      {
        label: "Login / Register",
        make: () => ({ id: uid(), type: "login", title: "Sign in" }),
        tier: "pro",
      },
    ],
  },
  {
    group: "Content",
    items: [
      {
        label: "FAQ",
        make: () => ({ id: uid(), type: "faq", items: [{ q: "Question?", a: "Answer." }] }),
      },
      {
        label: "Testimonial",
        make: () => ({
          id: uid(),
          type: "testimonial",
          quote: "Best service ever.",
          author: "Jane Doe",
          role: "Customer",
          rating: 5,
        }),
      },
      {
        label: "Social review",
        make: () => ({
          id: uid(),
          type: "social_review",
          provider: "google",
          url: "",
          rating: 5,
          text: "Loved it",
          author: "A customer",
        }),
        tier: "pro",
      },
      {
        label: "Archive (blog/services)",
        make: () => ({
          id: uid(),
          type: "archive",
          source: "blog",
          limit: 6,
          title: "Latest posts",
        }),
      },
    ],
  },
  {
    group: "Location & Social",
    items: [
      {
        label: "Map / branches",
        make: () => ({ id: uid(), type: "map", branches: [{ label: "Main branch", address: "" }] }),
        tier: "pro",
      },
      {
        label: "Social links",
        make: () => ({
          id: uid(),
          type: "social_links",
          links: [{ network: "Instagram", url: "" }],
        }),
      },
    ],
  },
  {
    group: "Layout",
    items: [
      {
        label: "Footer",
        make: () => ({
          id: uid(),
          type: "footer",
          columns: [{ heading: "Company", links: [{ label: "About", href: "/about" }] }],
        }),
      },
      {
        label: "Copyright",
        make: () => ({
          id: uid(),
          type: "copyright",
          text: `© ${new Date().getFullYear()} Your brand`,
        }),
      },
    ],
  },
  {
    group: "Advanced (Pro)",
    items: [
      {
        label: "Custom CSS",
        make: () => ({ id: uid(), type: "custom_css", css: "/* page-level CSS */" }),
        tier: "pro",
      },
      {
        label: "Disable right-click",
        make: () => ({ id: uid(), type: "disable_context_menu", enabled: true }),
        tier: "pro",
      },
      {
        label: "Shortcode",
        make: () => ({ id: uid(), type: "shortcode", code: "[booking]" }),
        tier: "pro",
      },
    ],
  },
];

function BuilderEditor() {
  const { id } = Route.useParams();
  const getFn = useServerFn(getBuilderDocument);
  const saveFn = useServerFn(saveBuilderDocument);
  const formsFn = useServerFn(listForms);
  const quotaFn = useServerFn(getBuilderQuota);

  const { data, isLoading, error } = useQuery({
    queryKey: ["builder-doc", id],
    queryFn: () => getFn({ data: { id } }),
  });
  const { data: formsData } = useQuery({ queryKey: ["forms"], queryFn: () => formsFn() });
  const { data: quota } = useQuery({ queryKey: ["builder-quota"], queryFn: () => quotaFn() });
  const premiumUnlocked = !!quota?.builder_widgets_premium;

  const [tree, setTree] = useState<Tree>({ sections: [] });
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const t = (data?.tree as Tree) ?? { sections: [] };
    setTree({ sections: Array.isArray(t.sections) ? t.sections : [] });
  }, [data]);

  if (isLoading)
    return (
      <DashboardShell>
        <p className="text-muted-foreground">Loading editor…</p>
      </DashboardShell>
    );
  if (error)
    return (
      <DashboardShell>
        <p className="text-destructive">{(error as Error).message}</p>
      </DashboardShell>
    );

  function add(block: Block) {
    setTree((t) => ({ sections: [...t.sections, block] }));
    setDirty(true);
  }
  function update(i: number, patch: Partial<Block>) {
    setTree((t) => ({
      sections: t.sections.map((b, idx) => (idx === i ? ({ ...b, ...patch } as Block) : b)),
    }));
    setDirty(true);
  }
  function remove(i: number) {
    setTree((t) => ({ sections: t.sections.filter((_, idx) => idx !== i) }));
    setDirty(true);
  }
  function move(i: number, dir: -1 | 1) {
    setTree((t) => {
      const arr = [...t.sections];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return t;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { sections: arr };
    });
    setDirty(true);
  }
  function duplicate(i: number) {
    setTree((t) => {
      const arr = [...t.sections];
      const clone = { ...arr[i], id: uid() } as Block;
      arr.splice(i + 1, 0, clone);
      return { sections: arr };
    });
    setDirty(true);
  }
  async function save() {
    setSaving(true);
    try {
      await saveFn({ data: { id, tree, kind: "manual" } });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">{data?.document.name}</h1>
            <p className="text-sm text-muted-foreground">
              {data?.document.kind} · {data?.document.status} · {tree.sections.length} block(s)
              {dirty ? " · unsaved" : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link to="/dashboard/builder">Back</Link>
            </Button>
            <Button onClick={save} disabled={!dirty || saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
          <aside className="space-y-4">
            {PALETTE.map((group) => (
              <div key={group.group}>
                <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  {group.group}
                </div>
                <div className="space-y-1.5">
                  {group.items.map((it) => {
                    const locked = it.tier === "pro" && !premiumUnlocked;
                    return (
                      <WidgetButton
                        key={it.label}
                        label={it.label}
                        tier={it.tier}
                        locked={locked}
                        onClick={() => {
                          if (locked) {
                            toast.error(
                              `"${it.label}" is a Pro widget. Upgrade your plan to use it.`,
                            );
                            return;
                          }
                          add(it.make());
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          <main className="space-y-3">
            {tree.sections.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-border bg-muted/30 p-12 text-center text-sm text-muted-foreground">
                Click a widget on the left to add it to your page.
              </div>
            ) : (
              tree.sections.map((b, i) => (
                <div key={b.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">
                      {b.type.replace(/_/g, " ")}
                    </span>
                    <div className="flex gap-1 text-xs">
                      <button
                        onClick={() => move(i, -1)}
                        className="px-2 py-1 hover:bg-muted rounded"
                        aria-label="Move up"
                      >
                        ↑
                      </button>
                      <button
                        onClick={() => move(i, 1)}
                        className="px-2 py-1 hover:bg-muted rounded"
                        aria-label="Move down"
                      >
                        ↓
                      </button>
                      <button
                        onClick={() => duplicate(i)}
                        className="px-2 py-1 hover:bg-muted rounded"
                      >
                        Duplicate
                      </button>
                      <button
                        onClick={() => remove(i)}
                        className="px-2 py-1 text-red-600 hover:bg-muted rounded"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <BlockEditor
                    block={b}
                    forms={formsData?.forms ?? []}
                    onChange={(p) => update(i, p)}
                  />
                </div>
              ))
            )}
          </main>
        </div>
      </div>
    </DashboardShell>
  );
}

function WidgetButton({
  label,
  onClick,
  tier,
  locked,
}: {
  label: string;
  onClick: () => void;
  tier?: "free" | "pro";
  locked?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded border border-border bg-card px-3 py-2 text-sm flex items-center justify-between gap-2 ${
        locked ? "opacity-60 hover:bg-amber-50" : "hover:bg-muted"
      }`}
      title={locked ? "Pro widget — upgrade your plan to use it" : undefined}
    >
      <span>+ {label}</span>
      {tier === "pro" && (
        <span
          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
            locked ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
          }`}
        >
          {locked ? "Pro 🔒" : "Pro"}
        </span>
      )}
    </button>
  );
}

function BlockEditor({
  block,
  forms,
  onChange,
}: {
  block: Block;
  forms: NonNullable<Awaited<ReturnType<typeof listForms>>>["forms"];
  onChange: (p: Partial<Block>) => void;
}) {
  const input = "w-full rounded border border-border bg-background px-3 py-2 text-sm";
  // Patch setter: the narrowing happens at the call sites (heading-level and
  // per-select `as` casts) so callers stay inside the `Block` union instead of
  // escaping to `any`.
  const set = (patch: Partial<Block>) => onChange(patch);

  switch (block.type) {
    case "heading":
      return (
        <div className="space-y-2">
          <input
            className={input}
            value={block.text}
            onChange={(e) => set({ text: e.target.value })}
          />
          <select
            className={input}
            value={block.level ?? 2}
            onChange={(e) => set({ level: Number(e.currentTarget.value) as 1 | 2 | 3 })}
          >
            <option value={1}>H1</option>
            <option value={2}>H2</option>
            <option value={3}>H3</option>
          </select>
        </div>
      );
    case "text":
      return (
        <textarea
          className={input}
          rows={3}
          value={block.text}
          onChange={(e) => set({ text: e.target.value })}
        />
      );
    case "image":
      return (
        <div className="space-y-2">
          <input
            className={input}
            placeholder="Image URL"
            value={block.src}
            onChange={(e) => set({ src: e.target.value })}
          />
          <input
            className={input}
            placeholder="Alt text"
            value={block.alt ?? ""}
            onChange={(e) => set({ alt: e.target.value })}
          />
          <input
            className={input}
            placeholder="Link (optional)"
            value={block.href ?? ""}
            onChange={(e) => set({ href: e.target.value })}
          />
          {block.src && (
            <img
              src={block.src}
              alt={block.alt ?? ""}
              loading="lazy"
              className="max-h-40 rounded border"
            />
          )}
        </div>
      );
    case "button":
      return (
        <div className="grid grid-cols-2 gap-2">
          <input
            className={input}
            placeholder="Label"
            value={block.label}
            onChange={(e) => set({ label: e.target.value })}
          />
          <input
            className={input}
            placeholder="URL"
            value={block.href}
            onChange={(e) => set({ href: e.target.value })}
          />
          <select
            className={input}
            value={block.variant ?? "primary"}
            onChange={(e) => set({ variant: e.target.value as "primary" | "outline" })}
          >
            <option value="primary">Primary</option>
            <option value="outline">Outline</option>
          </select>
        </div>
      );
    case "divider":
      return <hr className="border-border" />;
    case "spacer":
      return (
        <input
          className={input}
          type="number"
          min={4}
          value={block.height ?? 32}
          onChange={(e) => set({ height: Number(e.target.value) })}
          placeholder="Height (px)"
        />
      );
    case "video":
      return (
        <div className="space-y-2">
          <input
            className={input}
            placeholder="YouTube/Vimeo URL"
            value={block.url}
            onChange={(e) => set({ url: e.target.value })}
          />
          <input
            className={input}
            placeholder="Caption"
            value={block.caption ?? ""}
            onChange={(e) => set({ caption: e.target.value })}
          />
        </div>
      );
    case "html":
      return (
        <textarea
          className={`${input} font-mono`}
          rows={5}
          value={block.html}
          onChange={(e) => set({ html: e.target.value })}
        />
      );
    case "newsletter":
      return (
        <div className="space-y-2">
          <input
            className={input}
            placeholder="Title"
            value={block.title ?? ""}
            onChange={(e) => set({ title: e.target.value })}
          />
          <input
            className={input}
            placeholder="Button label"
            value={block.cta ?? ""}
            onChange={(e) => set({ cta: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Submissions land in Dashboard → Newsletter.
          </p>
        </div>
      );
    case "lead_form":
      return (
        <div className="space-y-2">
          <input
            className={input}
            placeholder="Title"
            value={block.title ?? ""}
            onChange={(e) => set({ title: e.target.value })}
          />
          <select
            className={input}
            value={block.formId ?? ""}
            onChange={(e) => set({ formId: e.target.value })}
          >
            <option value="">— pick a form —</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">Submissions land in Dashboard → Leads.</p>
        </div>
      );
    case "signup":
    case "login":
      return (
        <div className="space-y-2">
          <input
            className={input}
            placeholder="Title"
            value={block.title ?? ""}
            onChange={(e) => set({ title: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Renders the public {block.type === "signup" ? "sign-up" : "login"} form for visitors.
          </p>
        </div>
      );
    case "faq":
      return (
        <div className="space-y-2">
          {block.items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2">
              <input
                className={input}
                aria-label={`FAQ question ${idx + 1}`}
                placeholder="Question"
                value={it.q}
                onChange={(e) => {
                  const items = [...block.items];
                  items[idx] = { ...items[idx], q: e.target.value };
                  set({ items });
                }}
              />
              <input
                className={input}
                aria-label={`FAQ answer ${idx + 1}`}
                placeholder="Answer"
                value={it.a}
                onChange={(e) => {
                  const items = [...block.items];
                  items[idx] = { ...items[idx], a: e.target.value };
                  set({ items });
                }}
              />
            </div>
          ))}
          <button
            className="text-xs text-primary"
            onClick={() => set({ items: [...block.items, { q: "", a: "" }] })}
          >
            + Add Q&A
          </button>
        </div>
      );
    case "testimonial":
      return (
        <div className="space-y-2">
          <textarea
            className={input}
            rows={2}
            placeholder="Quote"
            aria-label="Testimonial quote"
            value={block.quote}
            onChange={(e) => set({ quote: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              className={input}
              aria-label="Testimonial author"
              placeholder="Author"
              value={block.author}
              onChange={(e) => set({ author: e.target.value })}
            />
            <input
              className={input}
              aria-label="Testimonial author role"
              placeholder="Role"
              value={block.role ?? ""}
              onChange={(e) => set({ role: e.target.value })}
            />
            <input
              className={input}
              type="number"
              min={1}
              max={5}
              aria-label="Testimonial rating"
              value={block.rating ?? 5}
              onChange={(e) => set({ rating: Number(e.target.value) })}
            />
          </div>
        </div>
      );
    case "social_review":
      return (
        <div className="space-y-2">
          <select
            className={input}
            aria-label="Review provider"
            value={block.provider}
            onChange={(e) => set({ provider: e.target.value as "google" | "trustpilot" | "yelp" })}
          >
            <option value="google">Google</option>
            <option value="trustpilot">Trustpilot</option>
            <option value="yelp">Yelp</option>
          </select>
          <input
            className={input}
            aria-label="Review URL"
            placeholder="Review URL"
            value={block.url}
            onChange={(e) => set({ url: e.target.value })}
          />
          <textarea
            className={input}
            rows={2}
            placeholder="Review text"
            aria-label="Review text"
            value={block.text ?? ""}
            onChange={(e) => set({ text: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              className={input}
              aria-label="Review author"
              placeholder="Author"
              value={block.author ?? ""}
              onChange={(e) => set({ author: e.target.value })}
            />
            <input
              className={input}
              aria-label="Review rating"
              type="number"
              min={1}
              max={5}
              value={block.rating ?? 5}
              onChange={(e) => set({ rating: Number(e.target.value) })}
            />
          </div>
        </div>
      );
    case "archive":
      return (
        <div className="space-y-2">
          <input
            className={input}
            aria-label="Archive title"
            placeholder="Title"
            value={block.title ?? ""}
            onChange={(e) => set({ title: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              className={input}
              aria-label="Archive source"
              value={block.source}
              onChange={(e) => set({ source: e.target.value as "blog" | "services" | "events" })}
            >
              <option value="blog">Blog posts</option>
              <option value="services">Services</option>
              <option value="events">Events</option>
            </select>
            <input
              className={input}
              aria-label="Archive item limit"
              type="number"
              min={1}
              max={24}
              value={block.limit ?? 6}
              onChange={(e) => set({ limit: Number(e.target.value) })}
            />
          </div>
        </div>
      );
    case "map":
      return (
        <div className="space-y-2">
          {block.branches.map((br, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2">
              <input
                className={input}
                aria-label={`Branch ${idx + 1} label`}
                placeholder="Branch label"
                value={br.label}
                onChange={(e) => {
                  const branches = [...block.branches];
                  branches[idx] = { ...branches[idx], label: e.target.value };
                  set({ branches });
                }}
              />
              <input
                className={input}
                aria-label={`Branch ${idx + 1} address`}
                placeholder="Address"
                value={br.address}
                onChange={(e) => {
                  const branches = [...block.branches];
                  branches[idx] = { ...branches[idx], address: e.target.value };
                  set({ branches });
                }}
              />
            </div>
          ))}
          <button
            className="text-xs text-primary"
            onClick={() => set({ branches: [...block.branches, { label: "", address: "" }] })}
          >
            + Add branch
          </button>
          <p className="text-xs text-muted-foreground">
            Renders a Google Map with pins for every branch.
          </p>
        </div>
      );
    case "social_links":
      return (
        <div className="space-y-2">
          {block.links.map((l, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2">
              <input
                className={input}
                aria-label={`Social link ${idx + 1} network`}
                placeholder="Network"
                value={l.network}
                onChange={(e) => {
                  const links = [...block.links];
                  links[idx] = { ...links[idx], network: e.target.value };
                  set({ links });
                }}
              />
              <input
                className={input}
                aria-label={`Social link ${idx + 1} URL`}
                placeholder="URL"
                value={l.url}
                onChange={(e) => {
                  const links = [...block.links];
                  links[idx] = { ...links[idx], url: e.target.value };
                  set({ links });
                }}
              />
            </div>
          ))}
          <button
            className="text-xs text-primary"
            onClick={() => set({ links: [...block.links, { network: "", url: "" }] })}
          >
            + Add link
          </button>
        </div>
      );
    case "footer":
      return (
        <div className="space-y-3">
          {block.columns.map((col, idx) => (
            <div key={idx} className="rounded border border-border p-2 space-y-2">
              <input
                className={input}
                aria-label={`Footer column ${idx + 1} heading`}
                placeholder="Column heading"
                value={col.heading}
                onChange={(e) => {
                  const columns = [...block.columns];
                  columns[idx] = { ...columns[idx], heading: e.target.value };
                  set({ columns });
                }}
              />
              {col.links.map((lnk, lidx) => (
                <div key={lidx} className="grid grid-cols-2 gap-2">
                  <input
                    className={input}
                    aria-label={`Footer column ${idx + 1}, link ${lidx + 1} label`}
                    placeholder="Label"
                    value={lnk.label}
                    onChange={(e) => {
                      const columns = [...block.columns];
                      const links = [...columns[idx].links];
                      links[lidx] = { ...links[lidx], label: e.target.value };
                      columns[idx] = { ...columns[idx], links };
                      set({ columns });
                    }}
                  />
                  <input
                    className={input}
                    aria-label={`Footer column ${idx + 1}, link ${lidx + 1} URL`}
                    placeholder="href"
                    value={lnk.href}
                    onChange={(e) => {
                      const columns = [...block.columns];
                      const links = [...columns[idx].links];
                      links[lidx] = { ...links[lidx], href: e.target.value };
                      columns[idx] = { ...columns[idx], links };
                      set({ columns });
                    }}
                  />
                </div>
              ))}
              <button
                className="text-xs text-primary"
                onClick={() => {
                  const columns = [...block.columns];
                  columns[idx] = {
                    ...columns[idx],
                    links: [...columns[idx].links, { label: "", href: "" }],
                  };
                  set({ columns });
                }}
              >
                + Add link
              </button>
            </div>
          ))}
          <button
            className="text-xs text-primary"
            onClick={() => set({ columns: [...block.columns, { heading: "", links: [] }] })}
          >
            + Add column
          </button>
        </div>
      );
    case "copyright":
      return (
        <input
          className={input}
          aria-label="Copyright text"
          value={block.text}
          onChange={(e) => set({ text: e.target.value })}
        />
      );
    case "custom_css":
      return (
        <textarea
          className={`${input} font-mono`}
          rows={6}
          value={block.css}
          aria-label="Custom CSS"
          onChange={(e) => set({ css: e.target.value })}
          placeholder="/* CSS scoped to this page */"
        />
      );
    case "disable_context_menu":
      return (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={block.enabled}
            onChange={(e) => set({ enabled: e.target.checked })}
          />
          Disable right-click on the published page
        </label>
      );
    case "shortcode":
      return (
        <div className="space-y-2">
          <textarea
            className={`${input} font-mono`}
            rows={4}
            value={block.code}
            aria-label="Shortcode content"
            onChange={(e) => set({ code: e.target.value })}
            placeholder='[booking]&#10;[services title="Our menu"]&#10;[faq]'
          />
          <p className="text-xs text-muted-foreground">
            Supported: <code>[booking]</code>, <code>[services]</code>, <code>[staff]</code>,{" "}
            <code>[gallery]</code>, <code>[cta label="Book" href="/book"]</code>,{" "}
            <code>[html]…[/html]</code>. One per line.
          </p>
        </div>
      );
  }
  return null;
}
