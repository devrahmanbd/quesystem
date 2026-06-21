import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { getMyCompany } from "@/lib/companies.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard/embed")({
  component: EmbedPage,
});

function EmbedPage() {
  const getMine = useServerFn(getMyCompany);
  const { data: company, isLoading } = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });
  const [mode, setMode] = useState<"script" | "iframe" | "link">("script");

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const slug = company?.slug ?? "";

  const snippet = useMemo(() => {
    if (!slug) return "";
    if (mode === "script") {
      return `<div data-que-booking="${slug}"></div>\n<script src="${origin}/api/public/embed/${slug}.js" async></script>`;
    }
    if (mode === "iframe") {
      return `<iframe src="${origin}/u/${slug}/book?embed=1" title="Book an appointment" style="width:100%;min-height:720px;border:0" loading="lazy"></iframe>`;
    }
    return `${origin}/u/${slug}/book`;
  }, [mode, origin, slug]);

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
        <p className="mt-2 text-sm text-muted-foreground">Set up your profile to generate an embed snippet.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="lg:col-span-2 rounded-xl border border-border bg-card p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Embed</p>
        <h1 className="mt-3 font-display text-3xl">Add booking to any website</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Paste the snippet into your site's HTML. The widget auto-resizes to fit your booking flow.
        </p>

        <div className="mt-6 inline-flex rounded-lg border border-border p-1">
          {(["script", "iframe", "link"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-md px-4 py-2 text-sm capitalize ${mode === m ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
            >
              {m === "script" ? "Script tag" : m === "iframe" ? "Inline iframe" : "Direct link"}
            </button>
          ))}
        </div>

        <pre className="mt-4 overflow-auto rounded-lg border border-border bg-muted p-4 text-xs leading-relaxed">
          <code>{snippet}</code>
        </pre>
        <div className="mt-4">
          <Button onClick={copy}>Copy snippet</Button>
        </div>
      </section>

      <aside className="rounded-xl border border-border bg-card p-8">
        <h3 className="font-display text-xl">Preview</h3>
        <p className="mt-2 text-xs text-muted-foreground">Live render of the embed.</p>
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
