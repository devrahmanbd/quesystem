/**
 * Email transport tests — SMTP-ONLY (owner decision 2026-11-28, enforced
 * 2026-12-12 in the notification-router build).
 *
 * The former matrix (SMTP-first with Resend fallback) is gone: Resend was
 * removed as a transport, so there is no fallback and a stored Resend key
 * sends nothing. Pinned here:
 *   - SMTP unconfigured/incomplete -> loud failure, zero network
 *   - SMTP configured              -> SMTP branch, fetch never called
 *   - SMTP fails                   -> one visible error naming smtp
 *
 * The provider enable switch (default OFF) sits in the router above this
 * layer and is pinned in notification-router.test.ts. Real-wire SMTP
 * behaviour is covered in notifications-smtp-transport.test.ts.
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

describe("sendEmail is SMTP-only", () => {
  it("fails loudly when SMTP is not configured, with zero network calls", async () => {
    await expect(sendEmail({ ...MSG })).rejects.toThrow(/No email transport configured/);
    expect(hoisted.createTransport).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats an incomplete SMTP config (host only) as unconfigured", async () => {
    setSettings({ SMTP_HOST: "smtp.example.com" });
    await expect(sendEmail({ ...MSG })).rejects.toThrow(/No email transport configured/);
    expect(hoisted.createTransport).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses SMTP when configured and never calls fetch (no Resend path)", async () => {
    setSettings(SMTP_FULL);
    smtpWorks();
    await expect(sendEmail({ ...MSG })).resolves.toBeUndefined();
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

  it("surfaces a visible error naming the SMTP failure when SMTP fails (no fallback)", async () => {
    setSettings(SMTP_FULL);
    smtpFails("connect failed");
    await expect(sendEmail({ ...MSG })).rejects.toThrow(/smtp/i);
    await expect(sendEmail({ ...MSG })).rejects.toThrow(/connect failed/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
