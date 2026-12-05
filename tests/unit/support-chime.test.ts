import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { SUPPORT_CHIME_URL, findNewUserMessages, playSupportChime } from "@/lib/support-chime";

describe("playSupportChime", () => {
  it("plays through the injected audio factory", () => {
    let plays = 0;
    playSupportChime(() => ({
      play: () => {
        plays += 1;
      },
    }));
    expect(plays).toBe(1);
  });

  it("is a no-op when no audio can be created", () => {
    expect(() => playSupportChime(() => undefined)).not.toThrow();
  });

  it("swallows a rejected play promise (autoplay block)", async () => {
    expect(() =>
      playSupportChime(() => ({ play: () => Promise.reject(new Error("blocked")) })),
    ).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it("is a no-op with the default factory outside a browser", () => {
    expect(() => playSupportChime()).not.toThrow();
  });

  it("points at the item's asset path", () => {
    expect(SUPPORT_CHIME_URL).toBe("/audio/support-chime.mp3");
  });
});

describe("findNewUserMessages", () => {
  it("returns only unseen user-role messages", () => {
    const seen = new Set(["m1"]);
    const incoming = [
      { id: "m1", role: "user", sessionId: "s1" },
      { id: "m2", role: "user", sessionId: "s1" },
      { id: "m3", role: "assistant", sessionId: "s1" },
      { id: "m4", role: "human_agent", sessionId: "s1" },
      { id: "m5", role: "user", sessionId: "s2" },
    ];
    expect(findNewUserMessages(seen, incoming).map((m) => m.id)).toEqual(["m2", "m5"]);
  });

  it("returns an empty list when nothing is new", () => {
    expect(
      findNewUserMessages(new Set(["m1"]), [{ id: "m1", role: "user", sessionId: "s1" }]),
    ).toEqual([]);
    expect(findNewUserMessages(new Set(), [])).toEqual([]);
  });
});

describe("support queue wiring (source contract)", () => {
  const root = process.cwd();
  const route = fs.readFileSync(
    path.join(root, "src/routes/_authenticated/dashboard.support.tsx"),
    "utf-8",
  );
  const hook = fs.readFileSync(path.join(root, "src/hooks/use-support-realtime.ts"), "utf-8");

  it("the chime asset exists and is a non-trivial file", () => {
    const asset = path.join(root, "public/audio/support-chime.mp3");
    expect(fs.existsSync(asset)).toBe(true);
    expect(fs.statSync(asset).size).toBeGreaterThan(1000);
  });

  it("the hook subscribes to both conversation tables and cleans up", () => {
    expect(hook).toContain("postgres_changes");
    expect(hook).toContain("conversation_messages");
    expect(hook).toContain("conversation_sessions");
    expect(hook).toContain("removeChannel");
  });

  it("the route wires realtime, chime, and the unread pulse", () => {
    expect(route).toContain("useSupportRealtime");
    expect(route).toContain("playSupportChime");
    expect(route).toContain("findNewUserMessages");
    expect(route).toContain("animate-ping");
    expect(route).toContain("New customer message");
  });

  it("the notes editor resets per session and the dead draft state is gone", () => {
    expect(route).toContain("key={activeSession.id}");
    expect(route).not.toContain("internalNoteDraft");
  });
});
