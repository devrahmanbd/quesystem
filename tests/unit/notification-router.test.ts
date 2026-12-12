/**
 * Notification router / adapters (2026-12-12).
 *
 * Pins the three amendment fixes and the router contract:
 *   1. UltraMsg never selected; Resend transport gone (SMTP-only).
 *   2. Real off switch: every channel OFF by default, independent of
 *      credential presence — fully credentialed + disabled = zero network
 *      calls + terminal `suppressed` (provider_disabled:<channel>).
 *      Enabled + unconfigured fails closed, no crash, no network.
 *   3. New provider tokens live in a service-role-only table as
 *      encrypted_* columns — a staff JWT cannot read them (migration
 *      contract asserted against the SQL, repo pattern).
 * Plus per-adapter mocked-transport payload shapes (Twilio, Meta WhatsApp
 * template with named parameters, Telegram, Discord, SMTP) and the
 * registry test: adding a provider is one adapter + one registration.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
import {
  dispatchNotification,
  resolveNotificationAdapter,
  resolveSmsGateway,
  sendBusinessAlert,
} from "@/lib/notification-adapters.server";
import {
  NotificationAdapterRegistry,
  PROVIDER_ENABLE_KEYS,
  isProviderEnabledValue,
  type NotificationAdapter,
  type NotificationContext,
} from "@/lib/notification-router";
import { selectSmsAdapter } from "@/lib/sms-gateway";
import { INTEGRATION_REGISTRY } from "@/lib/integration-registry.server";

const settings = vi.mocked(getPlatformSetting);
const fetchMock = vi.fn();
const root = resolve(import.meta.dirname, "../..");

const FULL_CTX: NotificationContext = {
  companyId: "company-1",
  smtpConfigured: true,
  twilio: { accountSid: "ACtest", authToken: "twilio-token", fromNumber: "+15550001111" },
  metaWhatsapp: {
    accessToken: "meta-token",
    phoneNumberId: "1234567890",
    templateName: "booking_reminder",
    templateLanguage: "en_US",
  },
  telegram: { botToken: "tg-token", chatId: "-100123" },
  discord: { botToken: "dc-token", channelId: "987654321" },
};

const SMTP_SETTINGS: Record<string, string> = {
  SMTP_HOST: "smtp.example.com",
  SMTP_USER: "smtp-user",
  SMTP_PASS: "smtp-pass",
  SMTP_PORT: "465",
  SMTP_FROM: "Que <noreply@example.com>",
};

function setSettings(map: Record<string, string>) {
  settings.mockImplementation(async (key: string) => map[key] ?? null);
}

function enableAll(extra: Record<string, string> = {}) {
  const map: Record<string, string> = { ...SMTP_SETTINGS, ...extra };
  for (const key of Object.values(PROVIDER_ENABLE_KEYS)) map[key] = "true";
  setSettings(map);
}

function fetchOk(json: unknown) {
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(json),
    json: async () => json,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  setSettings({});
  vi.stubGlobal("fetch", fetchMock);
  hoisted.sendMail.mockResolvedValue({ messageId: "<test@example.com>" });
  hoisted.close.mockImplementation(() => {});
  hoisted.createTransport.mockReturnValue({ sendMail: hoisted.sendMail, close: hoisted.close });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("provider enable switch (default OFF)", () => {
  it("only explicit affirmatives enable a channel", () => {
    for (const v of ["true", "TRUE", "1", "yes", "on", " true "]) {
      expect(isProviderEnabledValue(v)).toBe(true);
    }
    for (const v of [null, undefined, "", "false", "0", "no", "off", "enabled"]) {
      expect(isProviderEnabledValue(v)).toBe(false);
    }
  });

  it.each([
    [
      "email",
      {
        channel: "email" as const,
        to: "c@example.com",
        from: "Q <q@example.com>",
        subject: "Hi",
        body: "Body",
      },
    ],
    ["sms", { channel: "sms" as const, to: "+15550002222", body: "Body" }],
    [
      "whatsapp",
      {
        channel: "whatsapp" as const,
        to: "+15550002222",
        body: "Body",
        template: { name: "booking_reminder", language: "en_US" },
      },
    ],
    ["telegram", { channel: "telegram" as const, to: "-100123", body: "Alert" }],
    ["discord", { channel: "discord" as const, to: "987654321", body: "Alert" }],
  ])("%s: fully credentialed but disabled = suppressed, zero network", async (channel, message) => {
    // No enable keys set at all: default off, credentials present.
    setSettings({ ...SMTP_SETTINGS });
    const report = await dispatchNotification(message, FULL_CTX);
    expect(report.status).toBe("suppressed");
    expect(report.error).toBe(`provider_disabled:${channel}`);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(hoisted.createTransport).not.toHaveBeenCalled();
    expect(hoisted.sendMail).not.toHaveBeenCalled();
  });

  it("enabled but unconfigured fails closed with a clear suppressed result", async () => {
    enableAll();
    const report = await dispatchNotification(
      { channel: "sms", to: "+15550002222", body: "Body" },
      {},
    );
    expect(report).toMatchObject({
      status: "suppressed",
      error: "provider_not_configured:sms",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("adapters (mocked transport)", () => {
  it("twilio sms: enabled + configured sends and returns the SID", async () => {
    enableAll();
    fetchOk({ sid: "SM123" });
    const report = await dispatchNotification(
      { channel: "sms", to: "+15550002222", body: "Reminder" },
      FULL_CTX,
    );
    expect(report).toMatchObject({ status: "sent", providerId: "twilio", externalId: "SM123" });
    expect(String(fetchMock.mock.calls[0][0])).toContain("api.twilio.com");
    expect(String(fetchMock.mock.calls[0][1].body)).toContain("To=%2B15550002222");
  });

  it("provider failure maps to a retryable failed report, not suppressed", async () => {
    enableAll();
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: async () => "boom" });
    const report = await dispatchNotification(
      { channel: "sms", to: "+15550002222", body: "Reminder" },
      FULL_CTX,
    );
    expect(report.status).toBe("failed");
    expect(report.error).toMatch(/Twilio 500/);
  });

  it("meta whatsapp: template message with named parameters, never free-form", async () => {
    enableAll();
    fetchOk({ messages: [{ id: "wamid.123" }] });
    const report = await dispatchNotification(
      {
        channel: "whatsapp",
        to: "+15550002222",
        body: "rendered fallback copy",
        template: {
          name: "booking_reminder",
          language: "en_US",
          parameters: { customer_name: "Ada", scheduled_at_local: "Fri 10:00" },
        },
      },
      FULL_CTX,
    );
    expect(report).toMatchObject({
      status: "sent",
      providerId: "meta_whatsapp",
      externalId: "wamid.123",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://graph.facebook.com/v21.0/1234567890/messages");
    const payload = JSON.parse(String(init.body));
    expect(payload).toMatchObject({
      messaging_product: "whatsapp",
      to: "15550002222",
      type: "template",
      template: { name: "booking_reminder", language: { code: "en_US" } },
    });
    expect(payload.template.components[0].parameters).toEqual([
      { type: "text", parameter_name: "customer_name", text: "Ada" },
      { type: "text", parameter_name: "scheduled_at_local", text: "Fri 10:00" },
    ]);
    expect(payload.text).toBeUndefined();
  });

  it("meta whatsapp without a template is unsupported and makes no network call", async () => {
    enableAll();
    const ctx: NotificationContext = {
      metaWhatsapp: { accessToken: "meta-token", phoneNumberId: "1234567890" },
    };
    const report = await dispatchNotification(
      { channel: "whatsapp", to: "+15550002222", body: "free-form must not send" },
      ctx,
    );
    expect(report.status).toBe("unsupported");
    expect(report.error).toBe("whatsapp_template_not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("smtp email through the router", async () => {
    enableAll();
    const report = await dispatchNotification(
      {
        channel: "email",
        to: "c@example.com",
        from: "Q <q@example.com>",
        subject: "Hi",
        body: "Body",
      },
      FULL_CTX,
    );
    expect(report).toMatchObject({ status: "sent", providerId: "smtp" });
    expect(hoisted.sendMail).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("telegram business alert posts to the configured chat", async () => {
    enableAll();
    fetchOk({ ok: true, result: { message_id: 42 } });
    const report = await sendBusinessAlert("telegram", "New booking", FULL_CTX);
    expect(report).toMatchObject({ status: "sent", providerId: "telegram", externalId: "42" });
    expect(String(fetchMock.mock.calls[0][0])).toContain("api.telegram.org/bot");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      chat_id: "-100123",
      text: "New booking",
    });
  });

  it("discord business alert posts to the configured channel", async () => {
    enableAll();
    fetchOk({ id: "555" });
    const report = await sendBusinessAlert("discord", "New booking", FULL_CTX);
    expect(report).toMatchObject({ status: "sent", providerId: "discord", externalId: "555" });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "https://discord.com/api/v10/channels/987654321/messages",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      content: "New booking",
    });
  });
});

describe("registry / resolver", () => {
  it("resolves built-ins by channel + configured credentials", () => {
    expect(resolveNotificationAdapter("sms", FULL_CTX)?.id).toBe("twilio");
    expect(resolveNotificationAdapter("whatsapp", FULL_CTX)?.id).toBe("meta_whatsapp");
    expect(resolveSmsGateway("sms", FULL_CTX)?.id).toBe("twilio");
    expect(resolveNotificationAdapter("sms", {})).toBeNull();
  });

  it("connecting a new provider is one adapter + one registration", async () => {
    const sent: string[] = [];
    const fake: NotificationAdapter = {
      id: "fake-sms",
      name: "Fake SMS",
      channel: "sms",
      isConfigured: () => true,
      async send(message) {
        sent.push(message.to);
        return { status: "sent", channel: "sms", providerId: "fake-sms", externalId: "fake-1" };
      },
    };
    const registry = new NotificationAdapterRegistry().register(fake);
    const report = await dispatchNotification(
      { channel: "sms", to: "+15550002222", body: "Hi" },
      {},
      { registry, enabled: true },
    );
    expect(report).toMatchObject({ status: "sent", providerId: "fake-sms" });
    expect(sent).toEqual(["+15550002222"]);
  });
});

describe("rejected providers stay rejected", () => {
  it("ultramsg is never selected, even as the only credential", () => {
    expect(selectSmsAdapter({ channel: "sms", secrets: { ultramsg_instance_id: "i" } })).toBeNull();
    expect(
      selectSmsAdapter({ channel: "whatsapp", secrets: { ultramsg_instance_id: "i" } }),
    ).toBeNull();
    expect(INTEGRATION_REGISTRY["ultramsg"].readiness).toBe("future");
    expect(INTEGRATION_REGISTRY["resend"].readiness).toBe("future");
  });

  it("no Resend or UltraMsg transport remains in the sender module", () => {
    const source = readFileSync(resolve(root, "src/lib/notifications.server.ts"), "utf8");
    expect(source).not.toContain("api.resend.com");
    expect(source).not.toContain("api.ultramsg.com");
    expect(source).not.toContain("sendEmailResend");
    expect(source).not.toContain("sendWhatsAppUltraMsg");
  });
});

describe("provider secret storage (migration contract)", () => {
  const sql = readFileSync(
    resolve(root, "supabase/migrations/20261212090000_notification_provider_secrets.sql"),
    "utf8",
  );

  it("creates a service-role-only table: RLS on, anon/authenticated revoked", () => {
    expect(sql).toContain("CREATE TABLE public.company_notification_provider_secrets");
    expect(sql).toContain(
      "ALTER TABLE public.company_notification_provider_secrets ENABLE ROW LEVEL SECURITY",
    );
    expect(sql).toMatch(
      /REVOKE ALL ON public\.company_notification_provider_secrets FROM PUBLIC, anon, authenticated/,
    );
    expect(sql).toMatch(
      /GRANT ALL ON public\.company_notification_provider_secrets TO service_role/,
    );
    // No policy may open the table to authenticated (staff JWT) reads.
    expect(sql).not.toMatch(/CREATE POLICY/i);
    expect(sql).not.toMatch(/GRANT[^;]*TO[^;]*authenticated/i);
  });

  it("tokens are encrypted_* columns only; no plain token columns", () => {
    for (const col of [
      "encrypted_meta_whatsapp_access_token",
      "encrypted_telegram_bot_token",
      "encrypted_discord_bot_token",
    ]) {
      expect(sql).toContain(col);
    }
    // A plain (unencrypted) token column definition would match this.
    expect(sql).not.toMatch(
      /^\s+(meta_whatsapp_access_token|telegram_bot_token|discord_bot_token)\s+text/m,
    );
  });
});
