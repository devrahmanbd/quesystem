/** Closed analytics vocabulary shared by the browser emitter and public route. */
export const TRACK_EVENT_TYPES = [
  "page_view",
  "pageview",
  "cta_view",
  "cta_click",
  "cta_impression",
  "cta_activation",
  "form_start",
  "form_submit",
  "form_submit_attempt",
  "form_validation_error",
  "form_success",
  "form_error",
  "form_failure",
  "document_discovery",
  "public_cta_clicked",
  "interaction",
  "docs_code_copy",
  "docs_sidebar_click",
  "docs_search_click",
  "docs_theme_toggle",
  "docs_home_click",
  "docs_related_click",
  "docs_prev_click",
  "docs_next_click",
  "docs_hero_search_open",
  "docs_path_click",
  "docs_card_click",
  "workspace_foundation_ready",
  "workspace_capability_sync",
  "workspace_capability_fallback",
  "workspace_preference_read_failed",
  "workspace_preference_write_failed",
  "workspace_invalid_preference",
  "workspace_preference_changed",
] as const;

export type TrackEventType = (typeof TRACK_EVENT_TYPES)[number];

export function isTrackEventType(value: string): value is TrackEventType {
  return (TRACK_EVENT_TYPES as readonly string[]).includes(value);
}
