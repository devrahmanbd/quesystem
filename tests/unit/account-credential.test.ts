import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  allowAccountCredentialAttempt,
  requireFreshAccountPassword,
} from "@/lib/account-credential.server";

const mocks = vi.hoisted(() => ({
  rate: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/integrations/supabase/shared-client", () => ({
  createPublicClient: () => ({
    auth: { signInWithPassword: mocks.signIn, signOut: mocks.signOut },
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rate } }));

const activeClient = (live: boolean) =>
  ({
    rpc: vi.fn().mockResolvedValue({ data: live, error: null }),
    auth: {
      getUser: vi
        .fn()
        .mockResolvedValue({ data: { user: { id: "owned-user", email: "user@example.invalid" } } }),
    },
  }) as unknown as SupabaseClient;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rate.mockResolvedValue({ data: true, error: null });
});

describe("account credential verification", () => {
  it("checks the provider-issued identity and closes the temporary proof session", async () => {
    mocks.signIn.mockResolvedValue({
      data: { user: { id: "owned-user" }, session: {} },
      error: null,
    });
    mocks.signOut.mockResolvedValue({ error: null });
    await expect(
      requireFreshAccountPassword(activeClient(true), "owned-user", "current-password"),
    ).resolves.toBe("user@example.invalid");
    expect(mocks.signIn).toHaveBeenCalledWith({
      email: "user@example.invalid",
      password: "current-password",
    });
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("denies a revoked session before contacting the credential provider", async () => {
    await expect(
      requireFreshAccountPassword(activeClient(false), "owned-user", "current-password"),
    ).rejects.toThrow("Sign in again");
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("denies when rate-limit storage is unavailable", async () => {
    mocks.rate.mockRejectedValue(new Error("storage unavailable"));
    await expect(allowAccountCredentialAttempt("owned-user")).resolves.toBe(false);
    await expect(
      requireFreshAccountPassword(activeClient(true), "owned-user", "current-password"),
    ).rejects.toThrow("temporarily unavailable");
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("denies a rejected credential", async () => {
    mocks.signIn.mockResolvedValue({
      data: { user: null, session: null },
      error: new Error("provider rejected"),
    });
    await expect(
      requireFreshAccountPassword(activeClient(true), "owned-user", "wrong-password"),
    ).rejects.toThrow("verification failed");
  });

  it("denies when the temporary proof session cannot be signed out", async () => {
    mocks.signIn.mockResolvedValue({
      data: { user: { id: "owned-user" }, session: {} },
      error: null,
    });
    mocks.signOut.mockResolvedValue({ error: new Error("provider unavailable") });
    await expect(
      requireFreshAccountPassword(activeClient(true), "owned-user", "current-password"),
    ).rejects.toThrow("verification failed");
  });
});
