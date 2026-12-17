import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  openCalendarConnection,
  sealCalendarConnection,
} from "@/lib/calendar-feed-connection.server";

const scope = { companyId: randomUUID(), feedId: randomUUID() };
const connection = {
  url: "https://example.invalid/private-feed?token=synthetic-token",
  home: null,
  username: "synthetic-user",
  password: "synthetic-password",
};

afterEach(() => vi.unstubAllEnvs());
describe("calendar connection envelope", () => {
  it("round trips with unique nonces and rejects cross-feed or cross-company copies", () => {
    vi.stubEnv("CALENDAR_FEED_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    const stored = sealCalendarConnection(connection, scope);
    expect(stored).not.toContain(connection.password);
    expect(stored).not.toContain("synthetic-token");
    expect(sealCalendarConnection(connection, scope)).not.toBe(stored);
    expect(openCalendarConnection(stored, scope)).toEqual(connection);
    expect(() => openCalendarConnection(stored, { ...scope, feedId: randomUUID() })).toThrow();
    expect(() => openCalendarConnection(stored, { ...scope, companyId: randomUUID() })).toThrow();
    vi.stubEnv("CALENDAR_FEED_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    expect(() => openCalendarConnection(stored, scope)).toThrow("could not be opened");
  });

  it("rejects malformed and tampered envelopes without surfacing credential text", () => {
    vi.stubEnv("CALENDAR_FEED_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    const stored = sealCalendarConnection(connection, scope);
    const index = Math.floor(stored.length / 2);
    const altered =
      stored.slice(0, index) + (stored[index] === "a" ? "b" : "a") + stored.slice(index + 1);
    for (const value of ["v1:invalid", altered]) {
      expect(() => openCalendarConnection(value, scope)).toThrow(
        "Calendar connection could not be opened.",
      );
    }
  });

  it("fails closed on missing keys, legacy rows and unsafe URLs", () => {
    vi.stubEnv("CALENDAR_FEED_ENCRYPTION_KEY", "");
    expect(() => sealCalendarConnection(connection, scope)).toThrow("encryption is unavailable");
    expect(() => openCalendarConnection(null, scope)).toThrow("Reconnect");
    vi.stubEnv("CALENDAR_FEED_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    expect(() =>
      sealCalendarConnection({ ...connection, url: "https://user:secret@example.invalid" }, scope),
    ).toThrow("URL is invalid");
  });
});
