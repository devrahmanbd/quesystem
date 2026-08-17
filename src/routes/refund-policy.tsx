import { Link } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: publicMetaFor("/refund-policy", {
      title: "Refund Policy — QUE",
      description:
        "Read the QUE refund, cancellation, implementation, and billing policy information.",
    }),
  }),
  component: RefundPolicyPage,
});

function RefundPolicyPage() {
  return (
    <main className="que-marketing-page min-h-screen bg-background text-ink">
      <section className="border-b border-hairline bg-surface-1">
        <div className="mx-auto max-w-4xl px-6 py-24 lg:py-32">
          <p className="text-xs uppercase tracking-[0.28em] text-ink-muted">Legal · Refunds</p>
          <h1 className="mt-6 font-display text-5xl font-bold tracking-tight md:text-7xl">
            Refund Policy
          </h1>
          <p className="mt-8 text-lg leading-relaxed text-ink-muted">
            Clear terms for cancellations, refunds, implementation work, and billing questions.
          </p>
        </div>
      </section>
      <article className="mx-auto max-w-4xl px-6 py-20 lg:py-28">
        <p className="text-sm text-ink-muted">
          Effective date: to be confirmed before commercial launch.
        </p>
        <div className="mt-12 space-y-12 text-[15px] leading-relaxed text-ink-muted">
          <section>
            <h2 className="font-display text-3xl font-semibold text-ink">Policy status</h2>
            <p className="mt-4">
              QUE will publish the final refund policy before accepting paid subscriptions or
              implementation fees. This page is intentionally explicit about that status so a
              visitor is not asked to rely on an unpublished commercial promise.
            </p>
          </section>
          <section>
            <h2 className="font-display text-3xl font-semibold text-ink">
              What the final policy will explain
            </h2>
            <p className="mt-4">
              The final version will describe subscription cancellation timing, treatment of unused
              service periods, implementation and migration work, payment disputes, taxes,
              chargebacks, service credits, and the support path for a billing question. It will
              identify which terms apply to self-serve subscriptions, guided implementation, and any
              future enterprise agreement.
            </p>
          </section>
          <section>
            <h2 className="font-display text-3xl font-semibold text-ink">Before you purchase</h2>
            <p className="mt-4">
              For a current commercial answer, contact the QUE team and request the applicable order
              terms. Do not infer a refund entitlement from this placeholder page or from a plan
              displayed in an experiment.
            </p>
          </section>
        </div>
        <Link
          to="/contact"
          className="mt-12 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-medium text-background"
        >
          Ask about billing or refunds
        </Link>
      </article>
    </main>
  );
}
