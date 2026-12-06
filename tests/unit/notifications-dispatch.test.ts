/**
 * FS-3 (Phase 8) — notifications transport-selection tests.
 *
 * Behavioral tests for `sendEmail`'s dispatch matrix (fault table: the
 * notifications boundary Phase 6 graded **none**). Transports are faked at
 * the module boundary — platform settings via the suite's existing
 * `vi.mock("@/lib/platform-settings.server")` pattern, SMTP via a mocked
 * `nodemailer`, Resend via a stubbed global fetch. No real mail is sent.
 *
 * The matrix being pinned:
 *   - no transport configured        -> loud failure, never silent success
 *   - Resend only                    -> Resend branch
 *   - SMTP only                      -> SMTP branch
 *   - both, SMTP works               -> SMTP (documented precedence)
 *   - both, SMTP fails               -> falls back to Resend
 *   - selected transport(s) all fail -> one visible error naming the failures
 *   - incomplete SMTP config         -> not a transport; Resend is used
 *
 * Against the pre-FS-3 dispatcher, the fallback cases fail: the SMTP branch
 * was preferred unconditionally and its failure was terminal.
 *
 * WS18: the SMTP transport itself was replaced — worker-mailer, a
 * Cloudflare-Workers-only client that cannot load under the Node runtime,
 * gave way to nodemailer — so the mock boundary moved from `worker-mailer`
 * to `nodemailer`. The dispatch matrix pinned here is unchanged. Real-wire
 * SMTP behavior of the new transport is covered separately in
 * notifications-smtp-transport.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@/lib/platform-settings.server", () => ({
  getPlatformSetting: vi.fn(),
}));
vi.mock("nodemailer", () => ({
  createTransport: hoisted.createTransport,
}));

import { getPlatformSetting } from "@/lib/platform-settings.server";
import { sendEmail } from "@/lib/notifications.server";

const settings = vi.mocked(getPlatformSetting);
const fetchMock = vi.fn();

const SMTP_FULL: Record<string, string> = {
  SMTP_HOST: "smtp.example.com",
  SMTP_USER: "smtp-user",
  SMTP_PASS: "smtp-pass",
  SMTP_PORT: "465",
  SMTP_FROM: "Que <noreply@example.com>",
};

function setSettings(map: Record<string, string>) {
  settings.mockImplementation(async (key: string) => map[key] ?? null);
}

function smtpWorks() {
  hoisted.sendMail.mockResolvedValue({ messageId: "<test@example.com>" });
  hoisted.close.mockImplementation(() => {});
  hoisted.createTransport.mockReturnValue({ sendMail: hoisted.sendMail, close: hoisted.close });
}

function smtpFails(message = "connect failed") {
  hoisted.sendMail.mockRejectedValue(new Error(message));
  hoisted.close.mockImplementation(() => {});
  hoisted.createTransport.mockReturnValue({ sendMail: hoisted.sendMail, close: hoisted.close });
}

function resendResponds(ok: boolean, status = 200, body = "resend error body") {
  fetchMock.mockResolvedValue({
    ok,
    status,
    text: async () => body,
  });
}

const MSG = {
  from: "Que <noreply@example.com>",
  to: "customer@example.com",
  subject: "Hi",
  text: "Body",
};

beforeEach(() => {
  vi.clearAllMocks();
  setSettings({});
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendEmail transport selection (FS-3)", () => {
  it("fails loudly when no transport is configured", async () => {
    await expect(sendEmail({ ...MSG, apiKey: null })).rejects.toThrow(
      /No email transport configured/,
    );
    expect(hoisted.createTransport).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses Resend when only a Resend apiKey is present", async () => {
    resendResponds(true);
    await expect(sendEmail({ ...MSG, apiKey: "re_test" })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("api.resend.com");
    expect(hoisted.createTransport).not.toHaveBeenCalled();
  });

  it("uses SMTP when only SMTP is configured", async () => {
    setSettings(SMTP_FULL);
    smtpWorks();
    await expect(sendEmail({ ...MSG, apiKey: null })).resolves.toBeUndefined();
    expect(hoisted.createTransport).toHaveBeenCalledTimes(1);
    expect(hoisted.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.example.com",
        port: 465,
        secure: true,
        auth: { user: "smtp-user", pass: "smtp-pass" },
      }),
    );
    expect(hoisted.sendMail).toHaveBeenCalledTimes(1);
    expect(hoisted.sendMail.mock.calls[0][0]).toMatchObject({ to: MSG.to, subject: MSG.subject });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("prefers SMTP when both transports are configured and SMTP works", async () => {
    setSettings(SMTP_FULL);
    smtpWorks();
    resendResponds(true);
    await expect(sendEmail({ ...MSG, apiKey: "re_test" })).resolves.toBeUndefined();
    expect(hoisted.createTransport).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to Resend when the SMTP transport fails", async () => {
    setSettings(SMTP_FULL);
    smtpFails("connect failed");
    resendResponds(true);
    await expect(sendEmail({ ...MSG, apiKey: "re_test" })).resolves.toBeUndefined();
    expect(hoisted.createTransport).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("surfaces a visible error naming the SMTP failure when SMTP is the only transport and it fails", async () => {
    setSettings(SMTP_FULL);
    smtpFails("connect failed");
    await expect(sendEmail({ ...MSG, apiKey: null })).rejects.toThrow(/smtp/i);
    await expect(sendEmail({ ...MSG, apiKey: null })).rejects.toThrow(/connect failed/);
  });

  it("names both failures when SMTP and Resend both fail", async () => {
    setSettings(SMTP_FULL);
    smtpFails("connect failed");
    resendResponds(false, 500);
    const err = await sendEmail({ ...MSG, apiKey: "re_test" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/smtp/i);
    expect((err as Error).message).toMatch(/Resend 500/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("surfaces a Resend failure instead of swallowing it", async () => {
    resendResponds(false, 500);
    await expect(sendEmail({ ...MSG, apiKey: "re_test" })).rejects.toThrow(/Resend 500/);
  });

  it("treats an incomplete SMTP config (host only) as unconfigured and uses Resend", async () => {
    setSettings({ SMTP_HOST: "smtp.example.com" });
    resendResponds(true);
    await expect(sendEmail({ ...MSG, apiKey: "re_test" })).resolves.toBeUndefined();
    expect(hoisted.createTransport).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
