import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import marketingCss from "../styles/marketing-v3.css?url";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { submitSupportTicket } from "@/lib/tickets.functions";
import { QueLogo } from "@/components/que-logo";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export const Route = createFileRoute("/help")({
  ssr: false,
  // Phase 3.4: governed meta block from the public-seo contract;
  head: () => ({
    links: [canonicalLink("/help"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/help", {
      title: "Account help and recovery — QUE",
      description:
        "Open a QUE support ticket for account recovery, billing or technical problems, and find the right route for your question.",
    }),
  }),
  component: HelpPage,
});

const schema = z.object({
  contact_email: z.string().trim().email().max(255),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(4000),
  category: z.enum(["account_recovery", "billing", "technical", "other"]),
});

function HelpPage() {
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<"account_recovery" | "billing" | "technical" | "other">(
    "account_recovery",
  );
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit_fn = useServerFn(submitSupportTicket);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ contact_email: email, subject, message, category });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      await submit_fn({ data: parsed.data });
      setSent(true);
      toast.success("Ticket submitted. We'll reply by email.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit ticket");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="que-marketing-page">
      <PublicSiteNav className="que-site-nav" />
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Link to="/" className="flex items-center" aria-label="Que home">
          <QueLogo contextual className="h-9 w-9 text-foreground" />
        </Link>
        <h1 className="mt-8 font-display text-3xl">Account help & recovery</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Locked out, can't reset your password, or need admin assistance? Open a ticket and our
          team will respond by email.
        </p>

        {sent ? (
          <div className="mt-8 rounded-xl border border-border bg-card p-6">
            <h2 className="font-medium">Ticket received ✓</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Reference will be sent to {email}. Expect a reply within one business day.
            </p>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="mt-8 space-y-4 rounded-xl border border-border bg-card p-6"
          >
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="account_recovery">Account recovery</option>
                <option value="billing">Billing</option>
                <option value="technical">Technical issue</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Your email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Subject</label>
              <input
                required
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Describe the issue</label>
              <textarea
                required
                maxLength={4000}
                rows={6}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
            >
              {busy ? "Submitting…" : "Submit ticket"}
            </button>
          </form>
        )}
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}
