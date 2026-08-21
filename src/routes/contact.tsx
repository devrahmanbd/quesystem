import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import {
  activePublicLeadAttempts,
  canSubmitPublicLead,
  nextPublicLeadAttempts,
  safePublicLeadRetryAfter,
} from "@/lib/public-lead-guard";
import { LEAD_ROUTE_ADDRESSES, type LeadRoute } from "@/lib/marketing-conversion";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

const ATTEMPT_STORAGE_KEY = "que.public-lead-attempts";
const ROUTES: Array<{ id: LeadRoute; label: string; description: string }> = [
  {
    id: "sales",
    label: "Sales and fit",
    description: "Plans, rollout scope, or a serious evaluation.",
  },
  {
    id: "support",
    label: "Product support",
    description: "Help with an existing QUE workspace or workflow.",
  },
  {
    id: "security",
    label: "Security and privacy",
    description: "A responsible disclosure, review, or deployment question.",
  },
  {
    id: "partnership",
    label: "Partnership",
    description: "A considered integration or strategic conversation.",
  },
];

type FormState =
  | "empty"
  | "validation-error"
  | "rate-limited"
  | "delivery-pending"
  | "delivered"
  | "delivery-failed";
const BUSINESS_TYPES = [
  { id: "clinic_medspa", label: "Clinic / Medspa" },
  { id: "studio_salon", label: "Studio / Salon" },
  { id: "multi_location", label: "Multi-location" },
  { id: "other", label: "Other" },
] as const;

const TEAM_SIZES = [
  { id: "solo", label: "Just me" },
  { id: "2-10", label: "2 – 10 people" },
  { id: "11-50", label: "11 – 50 people" },
  { id: "50+", label: "50+ people" },
] as const;

const TIMELINES = [
  { id: "exploring", label: "Exploring options" },
  { id: "planning", label: "Planning this quarter" },
  { id: "ready_now", label: "Ready to start now" },
] as const;

type FormValues = {
  route: LeadRoute;
  name: string;
  replyAddress: string;
  organization: string;
  question: string;
  optionalUpdates: boolean;
  website: string;
  businessType: string;
  teamSize: string;
  timeline: string;
};

const initialValues: FormValues = {
  route: "sales",
  name: "",
  replyAddress: "",
  organization: "",
  question: "",
  optionalUpdates: false,
  website: "",
  businessType: "",
  teamSize: "",
  timeline: "",
};

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: publicMetaFor("/contact", {
        keywords: keywordsFor("/contact"),
      title: "Contact — QUE Support",
      description:
        "Choose the right QUE contact route and send enough context for a useful response.",
    }),
  }),
  component: ContactPage,
});

function ContactPage() {
  const [values, setValues] = useState<FormValues>(initialValues);
  const [state, setState] = useState<FormState>("empty");
  const [errors, setErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const [requestId, setRequestId] = useState("");
  const [retryAfter, setRetryAfter] = useState(0);

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    if (state === "validation-error" || state === "delivery-failed") setState("empty");
  }

  function validate() {
    const next: Partial<Record<keyof FormValues, string>> = {};
    if (values.name.trim().length < 2) next.name = "Add your name so we know who to address.";
    if (!/^\S+@\S+\.\S+$/.test(values.replyAddress.trim()))
      next.replyAddress = "Use a working email address.";
    if (values.question.trim().length < 20)
      next.question = "Add at least 20 characters so we can route a useful response.";
    return next;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const now = Date.now();
    const stored =
      typeof window === "undefined"
        ? []
        : activePublicLeadAttempts(
            (() => {
              try {
                return JSON.parse(window.localStorage.getItem(ATTEMPT_STORAGE_KEY) ?? "[]");
              } catch {
                return [];
              }
            })(),
            now,
          );
    if (!canSubmitPublicLead(stored, now)) {
      setRetryAfter(Math.ceil(300 - (now - (stored[0] ?? now)) / 1000));
      setState("rate-limited");
      return;
    }

    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setState("validation-error");
      return;
    }

    const attempts = nextPublicLeadAttempts(stored, now);
    try {
      window.localStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(attempts));
    } catch {
      /* storage is optional */
    }
    setState("delivery-pending");
    setErrors({});

    try {
      const response = await fetch("/api/public/marketing/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Request-ID": crypto.randomUUID() },
        body: JSON.stringify({
          ...values,
          page: "/contact",
          referrer: document.referrer.slice(0, 500),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        requestId?: string;
        retryAfter?: number;
      };
      setRequestId(payload.requestId ?? "");
      if (response.status === 429) {
        setRetryAfter(
          safePublicLeadRetryAfter(response.headers.get("Retry-After"), payload.retryAfter ?? 60),
        );
        setState("rate-limited");
        return;
      }
      if (!response.ok) {
        setState("delivery-failed");
        return;
      }
      setValues(initialValues);
      setState("delivered");
    } catch {
      setState("delivery-failed");
    }
  }

  return (
    <main id="que-main-content" tabIndex={-1} className="que-marketing-page que-marketing-page--contact">
      <PublicSiteNav />
      <section className="border-b border-hairline bg-surface-1">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:px-8 lg:py-20">
          <p className="text-xs uppercase tracking-[0.28em] text-ink-muted">Company · Contact</p>
          <h1 className="mt-4 max-w-4xl font-display text-5xl font-bold tracking-tight text-ink md:text-7xl">
            Tell us what you're trying to make easier.
          </h1>
          <p className="mt-6 max-w-3xl text-lg leading-8 text-ink-muted">
            No generic form, no sales wall — every request is routed to the team that can actually
            answer it. The more context you share, the more useful our first reply will be.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <section>
            <p className="que-marketing-page__eyebrow">Talk to QUE</p>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink">
              Make the next conversation useful.
            </h2>
            <p className="mt-6 text-lg leading-8 text-ink-muted">
              Tell us what you are trying to make more reliable. We will route the request to the
              right team, avoid making promises we cannot support, and reply within one business day
              where the route is monitored.
            </p>
            <div className="mt-10 space-y-5 rounded-2xl border border-hairline bg-surface-1 p-6">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-ink-subtle">
                Direct routes
              </p>
              {ROUTES.map((item) => (
                <div
                  key={item.id}
                  className="border-t border-hairline pt-4 first:border-0 first:pt-0"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-ink">{item.label}</span>
                    <a
                      className="text-sm text-que-primary hover:underline"
                      href={`mailto:${LEAD_ROUTE_ADDRESSES[item.id]}`}
                    >
                      {LEAD_ROUTE_ADDRESSES[item.id]}
                    </a>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-ink-muted">{item.description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-hairline bg-surface-1 p-6 shadow-[0_24px_80px_rgba(11,18,32,0.08)] sm:p-8">
            <div className="mb-8">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-ink-subtle">
                Monitored request
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-ink">
                Choose a route, then give us the operating context.
              </h2>
            </div>
            <form className="space-y-6" onSubmit={submit} noValidate>
              <div
                className="absolute -left-[10000px] h-px w-px overflow-hidden"
                aria-hidden="true"
              >
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={values.website}
                  onChange={(event) => update("website", event.target.value)}
                />
              </div>
              <fieldset>
                <legend className="text-sm font-semibold text-ink">What can we help with?</legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {ROUTES.map((item) => (
                    <label
                      key={item.id}
                      className={`cursor-pointer rounded-xl border p-4 transition ${values.route === item.id ? "border-que-primary bg-que-primary/5" : "border-hairline"}`}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="route"
                        value={item.id}
                        aria-label={`Contact route: ${item.label}`}
                        checked={values.route === item.id}
                        onChange={() => update("route", item.id)}
                      />
                      <span className="block font-semibold text-ink">{item.label}</span>
                      <span className="mt-1 block text-sm leading-5 text-ink-muted">
                        {item.description}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Name"
                  id="name"
                  value={values.name}
                  error={errors.name}
                  onChange={(value) => update("name", value)}
                />
                <Field
                  label="Work email"
                  id="replyAddress"
                  type="email"
                  value={values.replyAddress}
                  error={errors.replyAddress}
                  onChange={(value) => update("replyAddress", value)}
                />
              </div>
              <Field
                label="Organization (optional)"
                id="organization"
                value={values.organization}
                onChange={(value) => update("organization", value)}
              />
              <div className="grid gap-5 sm:grid-cols-3">
                <SelectField
                  label="Business type"
                  id="businessType"
                  value={values.businessType}
                  options={BUSINESS_TYPES}
                  onChange={(value) => update("businessType", value)}
                />
                <SelectField
                  label="Team size"
                  id="teamSize"
                  value={values.teamSize}
                  options={TEAM_SIZES}
                  onChange={(value) => update("teamSize", value)}
                />
                <SelectField
                  label="Timeline"
                  id="timeline"
                  value={values.timeline}
                  options={TIMELINES}
                  onChange={(value) => update("timeline", value)}
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-ink" htmlFor="question">
                  What should we understand first?
                </label>
                <textarea
                  id="question"
                  className={`mt-2 min-h-36 w-full rounded-xl border bg-transparent px-4 py-3 text-ink outline-none transition placeholder:text-ink-subtle focus:border-que-primary ${errors.question ? "border-red-500" : "border-hairline"}`}
                  placeholder="For example: your team size, workflow, deployment model, or the decision you are trying to make."
                  value={values.question}
                  onChange={(event) => update("question", event.target.value)}
                  aria-invalid={Boolean(errors.question)}
                />
                {errors.question && <p className="mt-2 text-sm text-red-600">{errors.question}</p>}
              </div>
              <div className="rounded-xl border border-hairline bg-background/70 px-4 py-3 text-sm leading-6 text-ink-muted">
                <strong className="text-ink">What happens next.</strong> Your request is
                rate-limited client-side and server-side, never sold, and routed by the path you
                selected. Sales fit questions go to the commercial team, workflow problems to
                product support, and security questions to the responsible owner. You will receive a
                reference ID and a response within one business day on monitored routes.
              </div>
              <label className="flex items-start gap-3 text-sm leading-6 text-ink-muted">
                <input
                  type="checkbox"
                  className="mt-1"
                  aria-label="Receive occasional relevant QUE updates"
                  checked={values.optionalUpdates}
                  onChange={(event) => update("optionalUpdates", event.target.checked)}
                />{" "}
                <span>
                  Send me occasional QUE updates that may be relevant to this request. This is
                  optional and is not required to receive a reply.
                </span>
              </label>
              <p className="text-xs leading-5 text-ink-subtle">
                By submitting, you agree that QUE may use the information to respond to this
                request. Do not include passwords, secrets, payment details, or confidential
                customer data. See our{" "}
                <a className="underline" href="/legal/privacy">
                  privacy policy
                </a>
                .
              </p>
              <button
                type="submit"
                disabled={state === "delivery-pending"}
                className="w-full rounded-xl bg-que-primary px-5 py-3.5 font-semibold text-white transition hover:bg-que-primary/90 disabled:cursor-wait disabled:opacity-60"
              >
                {state === "delivery-pending" ? "Sending securely…" : "Send request"}
              </button>
              <Status state={state} retryAfter={retryAfter} requestId={requestId} />
            </form>
          </section>
        </div>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

function Field({
  label,
  id,
  value,
  onChange,
  error,
  type = "text",
}: {
  label: string;
  id: keyof FormValues;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: string;
}) {
  return (
    <div>
      <label className="text-sm font-semibold text-ink" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={`mt-2 w-full rounded-xl border bg-transparent px-4 py-3 text-ink outline-none transition placeholder:text-ink-subtle focus:border-que-primary ${error ? "border-red-500" : "border-hairline"}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}

function SelectField({
  label,
  id,
  value,
  onChange,
  options,
}: {
  label: string;
  id: keyof FormValues;
  value: string;
  options: ReadonlyArray<{ id: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="text-sm font-semibold text-ink" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="mt-2 w-full rounded-xl border border-hairline bg-transparent px-4 py-3 text-ink outline-none transition focus:border-que-primary"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select…</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Status({
  state,
  retryAfter,
  requestId,
}: {
  state: FormState;
  retryAfter: number;
  requestId: string;
}) {
  if (state === "validation-error")
    return (
      <p role="alert" className="text-sm text-red-600">
        Please correct the highlighted fields before sending.
      </p>
    );
  if (state === "rate-limited")
    return (
      <p role="alert" className="text-sm text-amber-700">
        This form is temporarily paused to protect the inbox. Try again in about{" "}
        {Math.max(1, retryAfter)} seconds.
      </p>
    );
  if (state === "delivery-failed")
    return (
      <p role="alert" className="text-sm text-red-600">
        We could not record the request. Please retry, or email the selected route directly if the
        issue continues.
      </p>
    );
  if (state === "delivered")
    return (
      <p role="status" className="text-sm text-emerald-700">
        Got it — your request is on its way to the right team. We will review what you shared and
        get back to you within one business day. You will hear from a person who read your message,
        not a bot, and{" "}
        {requestId ? `you can reference #${requestId}` : "we will reply to this thread"}.
      </p>
    );
  return null;
}
