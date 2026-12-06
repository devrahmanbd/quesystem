import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

const KEY = "que_cookie_consent_v1";

type Consent = { necessary: true; analytics: boolean; marketing: boolean; ts: number };

function read(): Consent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Consent) : null;
  } catch {
    return null;
  }
}

function write(c: Consent) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(c));
    window.dispatchEvent(new CustomEvent("que:consent", { detail: c }));
  } catch {
    /* Storage may be unavailable (private mode / quota); consent still applies in memory. */
  }
}

export function CookieConsent() {
  // Signal Atlas hydration invariant: SSR and the browser must start from the
  // same closed surface. Reading localStorage in the initial render would make
  // a returning browser hide this dialog while SSR still emitted it, causing
  // React hydration error #418 across every public route.
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(true);

  useEffect(() => {
    const existing = read();
    if (!existing) {
      setShow(true);
    } else {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
    }
  }, []);

  if (!show) return null;

  const accept = (a: boolean, m: boolean) => {
    setAnalytics(a);
    setMarketing(m);
    write({ necessary: true, analytics: a, marketing: m, ts: Date.now() });
    setShow(false);
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie preferences"
      className="fixed inset-x-3 bottom-3 z-[100] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-md"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <p className="text-sm font-semibold text-slate-900">Cookies & your privacy</p>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          We use essential cookies to run the site, and optional cookies for analytics and
          marketing. You can change this any time. See our{" "}
          <Link
            to="/legal/$slug"
            params={{ slug: "cookies" }}
            className="underline underline-offset-2 hover:text-slate-900"
          >
            cookie policy
          </Link>
          .
        </p>

        {open && (
          <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <div className="flex items-center justify-between">
              <span className="font-medium">Strictly necessary</span>
              <span className="text-[10px] uppercase tracking-wider text-slate-500">Always on</span>
            </div>
            <label className="flex items-center justify-between">
              <span>Analytics</span>
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Marketing</span>
              <input
                type="checkbox"
                checked={marketing}
                onChange={(e) => setMarketing(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            onClick={() => accept(true, true)}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            Accept all
          </button>
          <button
            onClick={() => accept(false, false)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Reject non-essential
          </button>
          {open ? (
            <button
              onClick={() => accept(analytics, marketing)}
              className="ml-auto rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Save choices
            </button>
          ) : (
            <button
              onClick={() => setOpen(true)}
              className="ml-auto text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
            >
              Customize
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function getConsent(): Consent | null {
  return read();
}
