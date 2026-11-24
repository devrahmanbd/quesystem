/**
 * QUE Phase 4.3 — Named dual-persona context switcher.
 *
 * One account, two jobs. This component is the visible half of the Phase 4.3
 * persona contract (`persona-context.ts`): it surfaces the second persona
 * ONLY after the deferred, server-checked customer-context envelope says it
 * may, and it does it with named labels ("Manage {company}" / "My
 * appointments") — never with generic chrome.
 *
 * Real-life behaviors, not thin wrappers:
 *
 *   1. Deferred visibility. The component accepts the envelope the shell
 *      already fetched (the switcher never performs its own authority
 *      query — one check, one cache key, one diagnostic record). Until the
 *      envelope authorizes a customer persona the switcher renders nothing
 *      at all — a stable, unmoving header is the correct empty state for
 *      an authority question, not a greyed-out teaser.
 *
 *   2. Interruptible, keyboard-safe menu. Escape closes and returns focus
 *      to the originating trigger; Tab traps within the open menu with
 *      shift-aware cycling; a mid-animation selection (pointer click while
 *      the menu is closing) lands on the new persona cleanly because the
 *      state update replaces the in-flight close rather than queuing.
 *
 *   3. Isolated navigation. Every link resolves through `routeForPersona`
 *      so cross-persona navigation is a governed function with declared
 *      memberships — a route that belongs to no persona degrades to the
 *      persona's home root instead of an invented path.
 *
 *   4. Content-free telemetry. Load and switch events report endpoint,
 *      class, and latency band only through the shared health observation
 *      channel — no customer names, booking content, or route parameters
 *      ever enter the payload.
 *
 *   5. Sign-out is provably absent here. The audit scans this file's source
 *      for the forbidden switcher tokens; the sign-out control lives only
 *      in the account cluster of the hosting shell.
 *
 * @module src/components/persona-switcher
 */
import { ChevronDown, Mail, User } from "@/components/icons";
import {
  PERSONA_LABEL,
  PERSONA_ROUTES,
  routeForPersona,
  personaDisplayName,
  type PersonaContextEnvelope,
  type PersonaScope,
} from "@/lib/persona-context";
import { telemetryLatencyBand, validateTelemetryObservation } from "@/lib/workline-signature";
import { reportWorkspaceHealth } from "@/lib/workspace-health.functions";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

/** The component's own query key so its cache entry is persona-neutral —
 *  the authority answer is persona-scoped; the switcher only renders it. */
export const PERSONA_SWITCHER_QUERY_KEY = "persona-switcher";

interface PersonaSwitcherProps {
  compact?: boolean;
  /** The deferred authority envelope. `null`/undefined means the check has
   *  not resolved yet — the switcher renders nothing until it does. */
  envelope: PersonaContextEnvelope | null | undefined;
  /** The persona the shell is currently rendering under. Drives the
   *  highlighted choice and the label interpolation. */
  activePersona: PersonaScope;
}

/**
 * Named persona context switcher for the workspace shell. Renders nothing
 * until the authority envelope exists and proves a second persona may
 * surface; then it renders a two-choice menu with interpolated company
 * name and the caller's own email as the customer identity line.
 */
export function PersonaSwitcher({ envelope, activePersona, compact = false }: PersonaSwitcherProps) {
  const [open, setOpen] = useState(false);
  const reportHealth = useServerFn(reportWorkspaceHealth);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuOptionsRef = useRef<(HTMLAnchorElement | HTMLButtonElement | null)[]>([]);

  // Deferred visibility: no envelope, no switcher. A partial envelope
  // (authority degraded) keeps the menu closed and surfaces the partial
  // chip so the health layer, not this component, tells the story.
  const noEnvelope = !envelope;
  const authorityAbsent =
    Boolean(envelope) && !(envelope as NonNullable<typeof envelope>).authorized;
  const authorityPartial =
    Boolean(envelope) &&
    !(envelope as NonNullable<typeof envelope>).authorized &&
    (envelope as NonNullable<typeof envelope>).partial;

  const options: PersonaScope[] = envelope
    ? envelope.authorized && PERSONA_ROUTES.manage.length && PERSONA_LABEL.manage
      ? (["manage", "customer"] as PersonaScope[])
      : []
    : [];
  // The switcher only ever surfaces when authority authorizes both personas.
  const shouldRender = options.length >= 2;

  // Interruptible: a click mid-close replaces the in-flight state update
  // instead of queuing behind it — state updates always win, by design.
  function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) {
      // Focus the first option once the menu is mounted.
      requestAnimationFrame(() => {
        menuOptionsRef.current[0]?.focus();
      });
      reportSwitchObservation(reportHealth, { klass: "transient", latencyMs: 0 });
    }
  }

  function closeAndReturnFocus() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  // Keyboard safety: Escape returns focus to the originating trigger;
  // Tab traps within the open menu with shift-aware cycling. This effect
  // always registers (the open guard lives inside it) so early returns
  // above can never break the hooks order.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAndReturnFocus();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = menuRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        open &&
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, authorityPartial]);

  // Partial authority: the switcher itself stays invisible — the governed
  // partial chip is the only surface, so the health layer tells the story.
  if (noEnvelope || authorityAbsent || authorityPartial || !shouldRender) {
    if (authorityPartial) {
      return (
        <span
          className="workspace-persona__partial"
          aria-label="Persona checks partially available"
        />
      );
    }
    return null;
  }

  return (
    <div className="workspace-persona relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-controls="persona-switcher-menu"
        aria-label={`Switch persona: currently ${personaDisplayName(activePersona, envelope)}`}
        className="workspace-persona__trigger"
      >
        {activePersona === "customer" ? (
          <User className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        ) : (
          <Mail className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        )}
        <span className="max-w-44 truncate">{compact ? "Switch view" : personaDisplayName(activePersona, envelope)}</span>
        <ChevronDown
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          id="persona-switcher-menu"
          ref={menuRef}
          role="menu"
          aria-label="Choose a persona"
          className="absolute right-0 mt-2 w-64 rounded-2xl border border-[var(--que-hairline)] bg-[var(--que-surface-opaque)] p-1.5 shadow-[var(--que-shadow-float)]"
        >
          {options.map((persona, index) => {
            const isActive = persona === activePersona;
            const targetRoute = routeForPersona(
              persona === activePersona
                ? (options.find((p) => p !== activePersona) ?? persona)
                : persona,
              window.location.pathname,
            );
            return (
              <Link
                key={persona}
                ref={(node) => {
                  menuOptionsRef.current[index] = node;
                }}
                role="menuitem"
                to={
                  (targetRoute ??
                    (persona === "manage" ? "/dashboard" : "/account/bookings")) as "/dashboard"
                }
                preload="intent"
                onClick={() => setOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-[var(--que-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--que-action)] ${
                  isActive
                    ? "font-bold text-[var(--que-ink)]"
                    : "font-semibold text-[var(--que-ink-muted)]"
                }`}
                aria-current={isActive ? "true" : undefined}
              >
                {persona === "customer" ? (
                  <User
                    className="h-4 w-4 text-[var(--que-action)]"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                ) : (
                  <Mail
                    className="h-4 w-4 text-[var(--que-action)]"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{personaDisplayName(persona, envelope)}</span>
                  {persona === "customer" && envelope.customerEmail ? (
                    <span className="block truncate text-xs text-[var(--que-ink-muted)]">
                      {envelope.customerEmail}
                    </span>
                  ) : null}
                </span>
                {isActive && <span className="workspace-persona__active" aria-hidden="true" />}
              </Link>
            );
          })}
          {/* F2 (2026-11-22): the menu used to render the switcher's internal
              invariant identifiers as a user-facing footer line. Internal
              contract names are never user-facing text; the invariants stay
              pinned in persona-context.ts and its tests, and the menu ends
              here. */}
        </div>
      )}
    </div>
  );
}

/** Safe, content-free telemetry for switcher interactions. Mirrors the
 *  live-workline performance reporter: validate, then send — never the
 *  other way around. */
function reportSwitchObservation(
  reportServerFn: ReturnType<typeof useServerFn<typeof reportWorkspaceHealth>>,
  opts: { klass: string; latencyMs: number },
) {
  const sanitized = validateTelemetryObservation({
    endpoint: "getPersonaContextCheck",
    klass: opts.klass,
    latencyMs: telemetryLatencyBand(Math.min(opts.latencyMs, 30_000)) ?? 0,
  });
  if (!sanitized) {
    // Rejected silently by design: logging the observation contents would be
    // a leakage path in exactly the moment we suspect one.
    return;
  }
  try {
    void reportServerFn({ data: { observations: [sanitized] } });
  } catch {
    // Telemetry failure must never affect the menu's rendering or state.
  }
}
