// Normalize a Page Builder tree (legacy block kinds: heading/text/button/faq/…)
// into the canonical BlockSchema used by the public CMS renderer.
// Unsupported blocks are dropped silently so partial themes still render.

import type { Block } from "@/cms/blocks/registry";

type Loose = Record<string, any>;
let _n = 0;
const uid = (p = "n") => `${p}_${Date.now().toString(36)}_${(_n++).toString(36)}`;

export function normalizeBuilderTree(tree: unknown): Block[] {
  const sections: Loose[] =
    (tree as Loose)?.sections && Array.isArray((tree as Loose).sections)
      ? (tree as Loose).sections
      : Array.isArray(tree)
        ? (tree as Loose[])
        : [];

  const out: Block[] = [];
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i] ?? {};
    const t = s.type as string | undefined;
    if (!t) continue;

    // Hero collapse: heading(level=1) followed by text + optional button
    if (t === "heading" && (s.level ?? 1) === 1) {
      const next = sections[i + 1];
      const after = sections[i + 2];
      const isText = next?.type === "text";
      const isBtn = after?.type === "button";
      if (isText) {
        out.push({
          id: uid("hero"),
          type: "hero",
          props: {
            title: String(s.text ?? "Headline").slice(0, 200),
            subtitle: String(next.text ?? "").slice(0, 400) || undefined,
            ctaLabel: isBtn ? String(after.label ?? "Learn more").slice(0, 40) : undefined,
            ctaHref: isBtn ? String(after.href ?? "#").slice(0, 200) : undefined,
            align: "center",
          },
        });
        i += isBtn ? 2 : 1;
        continue;
      }
    }

    switch (t) {
      case "heading":
        out.push({
          id: uid("rt"),
          type: "richText",
          props: {
            body: `${"#".repeat(Math.min(6, Math.max(1, s.level ?? 2)))} ${String(s.text ?? "")}`,
          },
        });
        break;
      case "text":
        if (s.text)
          out.push({
            id: uid("rt"),
            type: "richText",
            props: { body: String(s.text).slice(0, 20000) },
          });
        break;
      case "button":
        out.push({
          id: uid("cta"),
          type: "cta",
          props: {
            title: String(s.label ?? "Take action").slice(0, 200),
            ctaLabel: String(s.label ?? "Click").slice(0, 40),
            ctaHref: String(s.href ?? "#").slice(0, 200),
          },
        });
        break;
      case "faq":
        out.push({
          id: uid("faq"),
          type: "faq",
          props: {
            items: Array.isArray(s.items)
              ? s.items
                  .map((it: Loose) => ({
                    q: String(it.q ?? "").slice(0, 200),
                    a: String(it.a ?? "").slice(0, 2000),
                  }))
                  .filter((it: { q: string; a: string }) => it.q && it.a)
                  .slice(0, 30)
              : [],
          },
        });
        break;
      case "testimonial": {
        const quote = String(s.quote ?? "").trim();
        if (quote) {
          out.push({
            id: uid("rt"),
            type: "richText",
            props: { body: `> ${quote}\n\n— ${s.author ?? ""}${s.role ? `, ${s.role}` : ""}` },
          });
        }
        break;
      }
      case "lead_form":
        out.push({
          id: uid("form"),
          type: "form",
          props: {
            title: String(s.title ?? "Get in touch").slice(0, 120),
            submitLabel: "Send",
            successMessage: "Thanks — we'll be in touch shortly.",
            fields: [
              { name: "name", label: "Your name", type: "text", required: true },
              { name: "email", label: "Email", type: "email", required: true },
              { name: "message", label: "Message", type: "textarea", required: true },
            ],
          },
        });
        break;
      case "newsletter":
        out.push({
          id: uid("form"),
          type: "form",
          props: {
            title: String(s.title ?? "Subscribe").slice(0, 120),
            submitLabel: String(s.cta ?? "Subscribe").slice(0, 40),
            successMessage: "You're subscribed.",
            fields: [{ name: "email", label: "Email", type: "email", required: true }],
          },
        });
        break;
      case "map": {
        const addresses = Array.isArray(s.branches)
          ? s.branches.map((b: Loose) => `**${b.label ?? ""}** — ${b.address ?? ""}`).join("\n\n")
          : "";
        if (addresses) out.push({ id: uid("rt"), type: "richText", props: { body: addresses } });
        break;
      }
      // Drop chrome / structural blocks the public renderer doesn't own
      case "footer":
      case "social_links":
      case "copyright":
      case "spacer":
      case "archive":
      default:
        break;
    }
  }
  return out;
}
