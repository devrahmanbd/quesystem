import { describe, expect, it } from "vitest";
import { TRACK_EVENT_TYPES, isTrackEventType } from "../../src/lib/analytics-events";

describe("analytics event vocabulary", () => {
  it("accepts every deliberate browser emission that previously produced public-track 400 responses", () => {
    for (const event of ["page_view", "public_cta_clicked", "interaction", "docs_code_copy"]) {
      expect(isTrackEventType(event)).toBe(true);
    }
  });

  it("keeps the server vocabulary explicit and rejects arbitrary client event names", () => {
    expect(TRACK_EVENT_TYPES).toContain("cta_click");
    expect(isTrackEventType("not_a_real_event")).toBe(false);
  });
});
