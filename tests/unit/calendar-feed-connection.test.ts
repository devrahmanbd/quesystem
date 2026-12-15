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
