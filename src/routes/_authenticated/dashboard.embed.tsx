import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { getMyCompany } from "@/lib/companies.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/dashboard/embed")({
  component: EmbedPage,
});

type Mode = "inline" | "popup" | "floating" | "iframe" | "link";

const MODE_LABEL: Record<Mode, string> = {
  inline: "Inline script",
  popup: "Popup button",
  floating: "Floating button",
  iframe: "Raw iframe",
  link: "Direct link",
};

function EmbedPage() {
  const getMine = useServerFn(getMyCompany);
  const { data: company, isLoading } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getMine(),
  });
  const [mode, setMode] = useState<Mode>("inline");
  const [color, setColor] = useState("#0f172a");
  const [label, setLabel] = useState("Book now");

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const slug = company?.slug ?? "";

  const snippet = useMemo(() => {
    if (!slug) return "";
    const enc = encodeURIComponent;
    const loaderQS = (extra: Record<string, string> = {}) => {
      const qs = new URLSearchParams({ mode, ...extra });
      return qs.toString();
    };
    if (mode === "inline") {
      return `<div data-que-booking="${slug}"></div>
<script src="${origin}/api/public/embed/${slug}.js?${loaderQS()}" async></script>`;
    }
    if (mode === "popup") {
      return `<button data-que-popup="${slug}">${label}</button>
<script src="${origin}/api/public/embed/${slug}.js?${loaderQS()}" async></script>`;
    }
    if (mode === "floating") {
      return `<script src="${origin}/api/public/embed/${slug}.js?${loaderQS({ color, label })}" async></script>`;
    }
    if (mode === "iframe") {
      return `<iframe src="${origin}/u/${slug}/book?embed=1" title="Book an appointment" style="width:100%;min-height:720px;border:0" loading="lazy"></iframe>`;
    }
    return `${origin}/u/${slug}/book?utm_source=${enc("yoursite")}&utm_medium=link`;
  }, [mode, origin, slug, color, label]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  }

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!company) {
    return (
      <div className="rounded-xl border border-border bg-card p-8">
        <h1 className="font-display text-2xl">Create a company first</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Set up your profile to generate an embed snippet.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="lg:col-span-2 rounded-xl border border-border bg-card p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Embed
        </p>
        <h1 className="mt-3 font-display text-3xl">Add booking to any website</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a variant, paste the snippet on your site. Pass <code>?utm_source=…</code>,{" "}
          <code>?lang=es</code>, or <code>?name=&amp;email=</code> on the link to prefill and track.
        </p>

        <div className="mt-6 flex flex-wrap gap-1 rounded-lg border border-border p-1">
          {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-md px-3 py-2 text-xs font-medium uppercase tracking-wider ${mode === m ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>

        {mode === "floating" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="fab-label">Button label</Label>
              <Input
                id="fab-label"
                value={label}
                maxLength={40}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="fab-color">Button color</Label>
              <Input
                id="fab-color"
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
          </div>
        )}

        <pre className="mt-4 overflow-auto rounded-lg border border-border bg-muted p-4 text-xs leading-relaxed">
          <code>{snippet}</code>
        </pre>
        <div className="mt-4 flex gap-2">
          <Button onClick={copy}>Copy snippet</Button>
          {mode === "link" && (
            <a
              className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm hover:bg-muted"
              href={snippet}
              target="_blank"
              rel="noreferrer"
            >
              Open link
            </a>
          )}
        </div>

        <details className="mt-6 rounded-lg border border-border bg-muted/30 p-4 text-sm">
          <summary className="cursor-pointer font-medium">Prefill &amp; tracking options</summary>
          <ul className="mt-3 grid gap-2 text-xs text-muted-foreground">
            <li>
              <code>?name=Jane&amp;email=jane@x.com&amp;phone=…&amp;notes=…</code> — prefill
              customer fields
            </li>
            <li>
              <code>?service=&lt;uuid&gt;&amp;staff=&lt;uuid&gt;</code> — preselect service or
              provider
            </li>
            <li>
              <code>?lang=en|es|fr|de</code> — set booker language
            </li>
            <li>
              <code>?utm_source=&amp;utm_medium=&amp;utm_campaign=&amp;ref=</code> — captured into
              the booking
            </li>
          </ul>
        </details>
      </section>

      <aside className="rounded-xl border border-border bg-card p-8">
        <h3 className="font-display text-xl">Preview</h3>
        <p className="mt-2 text-xs text-muted-foreground">Live render of the booker.</p>
        <div className="mt-4 overflow-hidden rounded-lg border border-border">
          <iframe
            src={`/u/${slug}/book?embed=1`}
            title="Embed preview"
            className="block w-full"
            style={{ height: 560, border: 0 }}
          />
        </div>
      </aside>
    </div>
  );
}
