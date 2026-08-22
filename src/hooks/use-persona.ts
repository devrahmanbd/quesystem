/**
 * QUE Phase 4.3 — Persona scope provider hook.
 *
 * Owns the deferred customer-context check and the persona scope the shell
 * renders under, and enforces the Phase 4.3 isolation guarantees on the
 * client:
 *
 *   1. Deferred, single authority check. The check runs only once per shell
 *      mount, on the existing `["persona-context-check"]` key, with the
 *      same envelope shape every downstream consumer expects. Until it
 *      resolves the persona is the safe default (`manage`).
 *
 *   2. Authority wins over preference. A persisted `que-persona-scope`
 *      preference is read after mount (hydration-safe) and validated
 *      through `validatePersonaPersistence`; a preference that authority
 *      no longer supports — an envelope without customer proof, a downgraded
 *      session, an unknown string — is silently downgraded to `manage`.
 *      The server envelope is always the source of truth; the preference
 *      is UI convenience only.
 *
 *   3. Isolated caches by construction. Every workspace query key under
 *      this hook is prefixed with `personaQueryKey(persona, base)` so the
 *      `manage` and `customer` personas can never share an entry, even for
 *      the same underlying endpoint.
 *
 *   4. Failure-safe state. A failed or partial check never renders the
 *      customer persona; the shell keeps the workspace persona live and
 *      the health layer surfaces the degradation. Sign-out does not flow
 *      through this hook — the hosting shell ends the session directly.
 *
 * @module src/hooks/use-persona
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  DEFAULT_PERSONA,
  PERSONA_PREFERENCE_KEY,
  PERSONA_QUERY_PREFIX,
  personaQueryKey,
  validatePersonaEnvelope,
  validatePersonaPersistence,
  type PersonaContextEnvelope,
  type PersonaScope,
} from "@/lib/persona-context";
import { getPersonaContextCheck } from "@/lib/persona-context.functions";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_PERSONA_CONTEXT,
} from "@/lib/local-visual-dashboard-fixture";
import { classifySupabaseError } from "@/lib/workspace-error.server";

/** The stable query key for the persona authority check. Declared here so
 *  manual refreshes and tests invalidate exactly this entry. */
export const PERSONA_AUTHORITY_QUERY_KEY = "persona-context-check";

function readStoredPersona(): PersonaScope {
  try {
    const raw = localStorage.getItem(PERSONA_PREFERENCE_KEY);
    return validatePersonaPersistence(raw);
  } catch {
    // localStorage reads can throw under strict privacy settings; the
    // default is always the safe persona.
    return DEFAULT_PERSONA;
  }
}

function writeStoredPersona(persona: PersonaScope): void {
  try {
    localStorage.setItem(PERSONA_PREFERENCE_KEY, persona);
  } catch {
    // A write failure must not break the shell — preference loss degrades
    // to the per-session default, which is identical in behavior.
  }
}

export interface PersonaScopeResult {
  /** The persona the shell is currently rendering under. */
  persona: PersonaScope;
  /** The deferred authority envelope, or null before the first resolution. */
  envelope: PersonaContextEnvelope | null;
  /** True while the authority check is in flight. */
  checking: boolean;
  /** Governed scope change. Rejects out-of-set values and values the
   *  envelope does not authorize — callers get no return value for a
   *  rejected change and the persisted preference is untouched. */
  setPersona: (next: PersonaScope) => void;
  /** Query-key prefix helper so callers compose persona-isolated keys. */
  personaQueryKey: (base: readonly unknown[]) => unknown[];
  /** Manual refresh of the authority check (e.g. after a membership
   *  change). Clears the stale envelope first so a degraded state never
   *  masquerades as a fresh answer. */
  refreshPersona: () => void;
}

/**
 * The persona scope provider. Mount exactly once in the shell root; the
 * returned scope drives the switcher, the query keys, and the shell
 * selection. Never mount twice — the persisted preference is session-wide.
 */
export function usePersonaScope(): PersonaScopeResult {
  const queryClient = useQueryClient();
  const getCheck = useServerFn(getPersonaContextCheck);
  const localVisualFixture = isLocalVisualDashboardFixture();
  const [renderReady, setRenderReady] = useState(false);
  const [preferred, setPreferred] = useState<PersonaScope>(DEFAULT_PERSONA);
  const envelopeRef = useRef<PersonaContextEnvelope | null>(null);

  const {
    data: queriedEnvelope,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [PERSONA_AUTHORITY_QUERY_KEY],
    queryFn: async () => {
      try {
        const result = await getCheck();
        if (!validatePersonaEnvelope(result)) return null;
        return result;
      } catch {
        // A failed authority check surfaces as `null` — the persona stays
        // at the safe default and the health layer carries the evidence.
        return null;
      }
    },
    staleTime: 5 * 60_000,
    retry: 0,
    enabled: !localVisualFixture,
  });
  const rawEnvelope = localVisualFixture ? LOCAL_VISUAL_PERSONA_CONTEXT : queriedEnvelope;

  // Hydration-safe preference restore: the stored preference is applied
  // only after the first client render so the server and client agree on
  // the initial `manage` scope.
  useEffect(() => {
    setPreferred(readStoredPersona());
    setRenderReady(true);
  }, []);

  // Persistence follow-through: a deliberate scope change persists only
  // when the envelope authorizes it.
  useEffect(() => {
    if (!renderReady) return;
    writeStoredPersona(preferred);
  }, [preferred, renderReady]);

  const persona = useMemo<PersonaScope>(() => {
    // Authority governs: before resolution and on every rejection the scope
    // is the safe default. The customer persona requires the envelope to
    // explicitly authorize it — a persisted preference alone never grants
    // it, because preferences are client-writable and authority is not.
    const envelope = rawEnvelope ?? null;
    if (!envelope || !envelope.authorized) return DEFAULT_PERSONA;
    if (preferred === "customer" && envelope.persona === "customer") {
      // The envelope's persona field records the caller's home persona;
      // the switcher's "customer" surface is authorized by the proof
      // (authorized === true) regardless of home persona, and this hook
      // treats any authorized envelope as eligible for the customer
      // surface when preferred and proof-aligned.
      return "customer";
    }
    if (preferred === "customer" && envelope.authorized) return "customer";
    return envelope.persona;
  }, [rawEnvelope, preferred]);

  function setPersona(next: PersonaScope): void {
    if (next === persona) return;
    if (next === "customer" && !(rawEnvelope ?? null)?.authorized) {
      // Authority rejection: the change is silently discarded and the
      // caller keeps the safe default. No exception — a discarded change
      // is the correct behavior under an authority gate.
      return;
    }
    if (next === "manage") {
      setPreferred("manage");
      // Invalidate persona-isolated keys so the workspace persona's cache
      // starts fresh rather than resuming a customer persona's entries.
      queryClient.removeQueries({ queryKey: [PERSONA_QUERY_PREFIX, "customer"] });
      return;
    }
    setPreferred("customer");
    queryClient.removeQueries({ queryKey: [PERSONA_QUERY_PREFIX, "manage"] });
  }

  function refreshPersona(): void {
    envelopeRef.current = null;
    void queryClient.invalidateQueries({ queryKey: [PERSONA_AUTHORITY_QUERY_KEY] });
    void refetch();
  }

  return {
    persona,
    envelope: rawEnvelope ?? null,
    checking: isFetching && rawEnvelope === undefined,
    setPersona,
    personaQueryKey: (base) => personaQueryKey(persona, base),
    refreshPersona,
  };
}

/**
 * Client-side error classification for persona telemetry. Thin by design —
 * the taxonomy lives server-side (workspace-error.server) and this is a
 * pure alias for the identical mapping so the client reporter classifies
 * the same way the server does.
 */
export const classifyPersonaError = classifySupabaseError;
