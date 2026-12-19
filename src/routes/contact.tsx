import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { breadcrumbScripts, jsonLdScripts, publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { BRAND_DESCRIPTION, buildContactPageJsonLd } from "@/lib/public-seo";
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
import marketingCss from "../styles/marketing-v3.css?url";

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
  { id: "2-10", label: "2 to 10 people" },
  { id: "11-50", label: "11 to 50 people" },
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
      title: "Contact QUE — sales, support and security questions",
      description:
        "Contact the QUE team about pricing, getting set up, product support, security or partnerships. Choose a category and tell us how your diary works today.",
    }),
    links: [canonicalLink("/contact"), { rel: "stylesheet", href: marketingCss }],
    scripts: [
      ...jsonLdScripts([
        buildContactPageJsonLd(
          { baseUrl: "https://que.qubickle.com", tagline: BRAND_DESCRIPTION },
          "https://que.qubickle.com/contact",
        ),
      ]),
      ...breadcrumbScripts([
        ["Home", "/"],
        ["Contact", "/contact"],
      ]),
    ],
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
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" tabIndex={-1}>
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">Contact us</h1>
            <p className="mkt-lede">
              Choose the category that fits your enquiry and tell us about your business. That helps
              your message reach the right team and makes our first reply more useful.
            </p>
          </div>
        </section>
        <section className="mkt-section">
          <div className="mkt-container">
            <figure className="mkt-photo mkt-photo--wide">
              <img
                src="/marketing/photo-salon-arrivals.webp"
                alt="Customers arriving inside a salon, walking past the front desk towards the treatment area."
                width={1165}
                height={1210}
                loading="lazy"
              />
            </figure>
          </div>
        </section>
        <section className="mkt-section">
          <div className="mkt-container">
            <div className="grid gap-12 lg:grid-cols-5 lg:gap-20">
              <div className="lg:col-span-2 flex flex-col gap-6">
                <h2 className="mkt-section-head">Before you write</h2>
                <p className="mkt-lede">
                  We will route the request to the right team, avoid making promises we cannot
                  support, and reply within one business day where the route is monitored.
                </p>
                <div className="flex flex-col gap-4">
                  <h3 className="mkt-title">Direct routes</h3>
                  <div className="mkt-contact-routes">
                    {ROUTES.map((item) => (
                      <div key={item.id} className="mkt-contact-route">
                        <div className="mkt-contact-route-head">
                          <span className="font-semibold">{item.label}</span>
                          <a
                            className="mkt-link text-sm"
                            href={`mailto:${LEAD_ROUTE_ADDRESSES[item.id]}`}
                          >
                            {LEAD_ROUTE_ADDRESSES[item.id]}
                          </a>
                        </div>
                        <p className="text-sm leading-6 mkt-muted">{item.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <section className="lg:col-span-3">
                <div className="mb-8">
                  <h2 className="mkt-section-head">Send an enquiry</h2>
                </div>
                <form className="space-y-6" onSubmit={submit} noValidate>
                  <div className="sr-only" aria-hidden="true">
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
                    <legend className="mkt-label">What can we help with?</legend>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {ROUTES.map((item) => (
                        <label
                          key={item.id}
                          className={`mkt-radio-card ${values.route === item.id ? "mkt-radio-card--checked" : ""}`}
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
                          <span className="block font-semibold">{item.label}</span>
                          <span className="mt-1 block text-sm leading-5">{item.description}</span>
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
                    <label className="mkt-label" htmlFor="question">
                      What should we understand first?
                    </label>
                    <textarea
                      id="question"
                      className={`mkt-textarea ${errors.question ? "mkt-textarea--error" : ""}`}
                      placeholder="For example: your team size, workflow, deployment model, or the decision you are trying to make."
                      value={values.question}
                      onChange={(event) => update("question", event.target.value)}
                      aria-invalid={Boolean(errors.question)}
                    />
                    {errors.question && <p className="mkt-field-error">{errors.question}</p>}
                  </div>
                  <div className="mkt-note">
                    <strong>What happens next.</strong> Your request is rate-limited client-side and
                    server-side, never sold, and routed by the path you selected. Sales fit
                    questions go to the commercial team, workflow problems to product support, and
                    security questions to the responsible owner. You will receive a reference ID and
                    a response within one business day on monitored routes.
                  </div>
                  <label className="flex items-start gap-3 text-sm leading-6 mkt-muted">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0"
                      aria-label="Receive occasional relevant QUE updates"
                      checked={values.optionalUpdates}
                      onChange={(event) => update("optionalUpdates", event.target.checked)}
                    />{" "}
                    <span>
                      Send me occasional QUE updates that may be relevant to this request. This is
                      optional and is not required to receive a reply.
                    </span>
                  </label>
                  <p className="mkt-caption">
                    By submitting, you agree that QUE may use the information to respond to this
                    request. Do not include passwords, secrets, payment details, or confidential
                    customer data. See our{" "}
                    <a className="mkt-link underline" href="/legal/privacy">
                      privacy policy
                    </a>
                    .
                  </p>
                  <button
                    type="submit"
                    disabled={state === "delivery-pending"}
                    className="mkt-btn mkt-btn-primary w-full justify-center"
                  >
                    {state === "delivery-pending" ? "Sending securely…" : "Send request"}
                  </button>
                  <Status state={state} retryAfter={retryAfter} requestId={requestId} />
                </form>
              </section>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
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
      <label className="mkt-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={`mkt-input ${error ? "mkt-input--error" : ""}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      {error && <p className="mkt-field-error">{error}</p>}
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
      <label className="mkt-label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="mkt-select"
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
      <p role="alert" className="mkt-status mkt-status--error">
        Please correct the highlighted fields before sending.
      </p>
    );
  if (state === "rate-limited")
    return (
      <p role="alert" className="mkt-status mkt-status--warning">
        This form is temporarily paused to protect the inbox. Try again in about{" "}
        {Math.max(1, retryAfter)} seconds.
      </p>
    );
  if (state === "delivery-failed")
    return (
      <p role="alert" className="mkt-status mkt-status--error">
        We could not record the request. Please retry, or email the selected route directly if the
        issue continues.
      </p>
    );
  if (state === "delivered")
    return (
      <p role="status" className="mkt-status mkt-status--success">
        Got it, your request is on its way to the right team. We will review what you shared and get
        back to you within one business day. You will hear from a person who read your message, not
        a bot, and {requestId ? `you can reference #${requestId}` : "we will reply to this thread"}.
      </p>
    );
  return null;
}
