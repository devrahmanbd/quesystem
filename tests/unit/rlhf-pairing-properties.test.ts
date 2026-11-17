/**
 * Property tests for the RLHF pairing core (pairRlhfRecords).
 * The generator builds a message universe and resolves each assistant
 * message's preceding prompt with the real rule (latest user message in
 * the same session with a strictly earlier timestamp). Properties pin
 * reward filtering, the limit, prompt/chosen pairing, channel
 * resolution, and determinism.
 */
import { describe, expect, it } from "vitest";
import {
  pairRlhfRecords,
  type RlhfSourceMessage,
} from "@/lib/ai/rlhf-pairing";
import {
  checkProperty,
  genFloat,
  genInt,
  genOneOf,
} from "./property-harness";

interface UniverseMessage {
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

interface Universe {
  messages: UniverseMessage[];
  assistantRows: RlhfSourceMessage[];
  channels: Record<string, string | null>;
  minReward: number;
  limit: number;
}

const SESSION_IDS = ["s1", "s2", "s3"] as const;
const CHANNELS = ["web_chat", "sms", "whatsapp"] as const;

function universeGen(rand: () => number): Universe {
  const base = Date.parse("2026-01-01T00:00:00Z");
  const count = genInt(0, 12)(rand);
  const messages: UniverseMessage[] = Array.from({ length: count }, (_, i) => ({
    sessionId: genOneOf(SESSION_IDS)(rand),
    role: genOneOf(["user", "assistant"] as const)(rand),
    content: `msg-${i}`,
    createdAt: new Date(base + i * 60_000).toISOString(),
  }));
  const channels: Record<string, string | null> = {};
  for (const id of SESSION_IDS) {
    channels[id] = rand() < 0.2 ? null : genOneOf(CHANNELS)(rand);
  }
  const assistantRows: RlhfSourceMessage[] = messages
    .filter((m) => m.role === "assistant")
    .map((m) => {
      const earlier = messages
        .filter(
          (u) =>
            u.sessionId === m.sessionId &&
            u.role === "user" &&
            u.createdAt < m.createdAt,
        )
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return {
        sessionId: m.sessionId,
        content: m.content,
        rewardScore: rand() < 0.2 ? null : genFloat(-1, 2)(rand),
        tokensUsed: rand() < 0.2 ? null : genInt(0, 500)(rand),
        createdAt: m.createdAt,
        precedingPrompt: earlier[0]?.content ?? null,
        channel: channels[m.sessionId] ?? null,
      };
    });
  return {
    messages,
    assistantRows,
    channels,
    minReward: genFloat(-0.5, 1.5)(rand),
    limit: genInt(1, 6)(rand),
  };
}

describe("pairRlhfRecords properties", () => {
  it("keeps every record at or above minReward and within the limit", () => {
    checkProperty("pairing-filter-limit", universeGen, 300, 23, (universe) => {
      const records = pairRlhfRecords({
        assistantMessages: universe.assistantRows,
        minReward: universe.minReward,
        limit: universe.limit,
      });
      expect(records.length).toBeLessThanOrEqual(universe.limit);
      for (const record of records) {
        expect(record.reward).toBeGreaterThanOrEqual(universe.minReward);
      }
    });
  });

  it("pairs every record with the latest earlier user message in the same session", () => {
    checkProperty("pairing-real-prompt", universeGen, 300, 29, (universe) => {
      const records = pairRlhfRecords({
        assistantMessages: universe.assistantRows,
        minReward: universe.minReward,
        limit: universe.limit,
      });
      for (const record of records) {
        expect(record.prompt.length).toBeGreaterThan(0);
        expect(record.chosen.length).toBeGreaterThan(0);
        const promptMsg = universe.messages.find(
          (m) =>
            m.sessionId === record.sessionId &&
            m.role === "user" &&
            m.content === record.prompt,
        );
        const chosenMsg = universe.messages.find(
          (m) =>
            m.sessionId === record.sessionId &&
            m.role === "assistant" &&
            m.content === record.chosen,
        );
        expect(promptMsg).toBeDefined();
        expect(chosenMsg).toBeDefined();
        expect(promptMsg!.createdAt < chosenMsg!.createdAt).toBe(true);
        // No later user message in the session precedes the chosen one.
        const laterUser = universe.messages.find(
          (m) =>
            m.sessionId === record.sessionId &&
            m.role === "user" &&
            m.createdAt > promptMsg!.createdAt &&
            m.createdAt < chosenMsg!.createdAt,
        );
        expect(laterUser).toBeUndefined();
      }
    });
  });

  it("resolves the session channel and reports unknown sessions honestly", () => {
    checkProperty("pairing-channel", universeGen, 300, 31, (universe) => {
      const records = pairRlhfRecords({
        assistantMessages: universe.assistantRows,
        minReward: universe.minReward,
        limit: universe.limit,
      });
      for (const record of records) {
        const expected = universe.channels[record.sessionId] ?? "unknown";
        expect(record.channel).toBe(expected);
      }
    });
  });

  it("is deterministic for the same input", () => {
    checkProperty("pairing-deterministic", universeGen, 200, 37, (universe) => {
      const args = {
        assistantMessages: universe.assistantRows,
        minReward: universe.minReward,
        limit: universe.limit,
      };
      expect(pairRlhfRecords(args)).toEqual(pairRlhfRecords(args));
    });
  });

  it("defaults a null reward score to 1.0", () => {
    const records = pairRlhfRecords({
      assistantMessages: [
        {
          sessionId: "s1",
          content: "answer",
          rewardScore: null,
          tokensUsed: null,
          createdAt: "2026-01-01T00:01:00Z",
          precedingPrompt: "question",
          channel: "sms",
        },
      ],
      minReward: 0,
      limit: 10,
    });
    expect(records).toEqual([
      {
        prompt: "question",
        chosen: "answer",
        reward: 1.0,
        sessionId: "s1",
        tokensUsed: 0,
        channel: "sms",
      },
    ]);
  });

  it("emits nothing when no user message precedes the assistant message", () => {
    const records = pairRlhfRecords({
      assistantMessages: [
        {
          sessionId: "s1",
          content: "answer",
          rewardScore: 1.0,
          tokensUsed: 10,
          createdAt: "2026-01-01T00:01:00Z",
          precedingPrompt: null,
          channel: "web_chat",
        },
      ],
      minReward: 0,
      limit: 10,
    });
    expect(records).toEqual([]);
  });
});
