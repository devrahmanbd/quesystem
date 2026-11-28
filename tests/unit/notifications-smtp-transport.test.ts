/**
 * WS18 — real-wire SMTP transport tests.
 *
 * sendEmailSmtp used to run on worker-mailer (Cloudflare-Workers-only;
 * its cloudflare:sockets import cannot load under the Node runtime), so
 * application email could never send from the deployed app. It now runs
 * on nodemailer. These tests do NOT mock nodemailer: they stand up an
 * in-process fake SMTP server (node:net) on 127.0.0.1 and let the real
 * client speak real SMTP to it, asserting on the wire capture (envelope,
 * headers, body). Platform settings are mocked so smtpConfig() points at
 * the fake server. The mocked-boundary dispatch matrix lives in
 * notifications-dispatch.test.ts.
 */
import { createServer, type Server, type Socket } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/platform-settings.server", () => ({
  getPlatformSetting: vi.fn(),
}));

import { getPlatformSetting } from "@/lib/platform-settings.server";
import { sendEmail, sendEmailSmtp } from "@/lib/notifications.server";

const settings = vi.mocked(getPlatformSetting);

interface CapturedMail {
  mailFrom: string;
  rcptTo: string[];
  data: string;
}

function startFakeSmtpServer(captured: CapturedMail[]) {
  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    socket.setEncoding("utf8");
    let buffer = "";
    let inData = false;
    let dataLines: string[] = [];
    let current: CapturedMail = { mailFrom: "", rcptTo: [], data: "" };
    let authStage: "none" | "plain-wait" | "login-user" | "login-pass" = "none";
    const send = (line: string) => socket.write(line + "\r\n");
    send("220 fake.local ESMTP ready");
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      let idx: number;
      while ((idx = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            current.data = dataLines.join("\r\n");
            captured.push(current);
            current = { mailFrom: "", rcptTo: [], data: "" };
            dataLines = [];
            send("250 2.0.0 Ok queued");
          } else {
            dataLines.push(line.startsWith("..") ? line.slice(1) : line);
          }
          continue;
        }
        if (authStage === "plain-wait") {
          authStage = "none";
          send("235 2.7.0 Authentication successful");
          continue;
        }
        if (authStage === "login-user") {
          authStage = "login-pass";
          send("334 UGFzc3dvcmQ6");
          continue;
        }
        if (authStage === "login-pass") {
          authStage = "none";
          send("235 2.7.0 Authentication successful");
          continue;
        }
        const upper = line.toUpperCase();
        if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
          send("250-fake.local greets");
          send("250-AUTH PLAIN LOGIN");
          send("250 8BITMIME");
        } else if (upper.startsWith("AUTH PLAIN")) {
          if (line.split(" ").length >= 3) {
            send("235 2.7.0 Authentication successful");
          } else {
            authStage = "plain-wait";
            send("334 ");
          }
        } else if (upper.startsWith("AUTH LOGIN")) {
          authStage = "login-user";
          send("334 VXNlcm5hbWU6");
        } else if (upper.startsWith("AUTH")) {
          send("235 2.7.0 Authentication successful");
        } else if (upper.startsWith("MAIL FROM:")) {
          current.mailFrom = line.slice(line.indexOf(":") + 1).trim();
          send("250 2.1.0 Ok");
        } else if (upper.startsWith("RCPT TO:")) {
          current.rcptTo.push(line.slice(line.indexOf(":") + 1).trim());
          send("250 2.1.5 Ok");
        } else if (upper === "DATA") {
          inData = true;
          send("354 End data with <CR><LF>.<CR><LF>");
        } else if (upper.startsWith("RSET")) {
          current = { mailFrom: "", rcptTo: [], data: "" };
          send("250 2.0.0 Ok");
        } else if (upper.startsWith("QUIT")) {
          send("221 2.0.0 Bye");
          socket.end();
        } else {
          send("250 2.0.0 Ok");
        }
      }
    });
  });
  return { server, sockets };
}

const captured: CapturedMail[] = [];
let server: Server;
let sockets: Set<Socket>;
let port = 0;

function setSettings(map: Record<string, string>) {
  settings.mockImplementation(async (key: string) => map[key] ?? null);
}

function sinkSettings() {
  return {
    SMTP_HOST: "127.0.0.1",
    SMTP_USER: "sink-user",
    SMTP_PASS: "sink-pass",
    SMTP_PORT: String(port),
    SMTP_FROM: "Que <noreply@fake.local>",
  };
}

beforeAll(async () => {
  const started = startFakeSmtpServer(captured);
  server = started.server;
  sockets = started.sockets;
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  port = typeof addr === "object" && addr ? addr.port : 0;
  expect(port).toBeGreaterThan(0);
});

afterAll(async () => {
  for (const s of sockets) s.destroy();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  captured.length = 0;
  setSettings({});
});

describe("sendEmailSmtp over real SMTP (WS18)", () => {
  it(
    "delivers envelope, headers and body to a real SMTP server",
    async () => {
      setSettings(sinkSettings());
      await expect(
        sendEmailSmtp({
          to: "customer@example.com",
          subject: "WS18 wire probe",
          text: "Hello from the real transport.",
        }),
      ).resolves.toBeUndefined();
      expect(captured).toHaveLength(1);
      expect(captured[0].rcptTo).toEqual(["<customer@example.com>"]);
      expect(captured[0].data).toContain("Subject: WS18 wire probe");
      expect(captured[0].data).toContain("noreply@fake.local");
      expect(captured[0].data).toContain("Hello from the real transport.");
    },
    15_000,
  );

  it(
    "the dispatcher reaches the real SMTP transport when SMTP is configured",
    async () => {
      setSettings(sinkSettings());
      await expect(
        sendEmail({
          apiKey: null,
          from: "Que <noreply@fake.local>",
          to: "second@example.com",
          subject: "Dispatcher wire probe",
          text: "Sent through sendEmail.",
        }),
      ).resolves.toBeUndefined();
      expect(captured).toHaveLength(1);
      expect(captured[0].rcptTo).toEqual(["<second@example.com>"]);
      expect(captured[0].data).toContain("Subject: Dispatcher wire probe");
      expect(captured[0].data).toContain("Sent through sendEmail.");
    },
    15_000,
  );

  it("throws 'SMTP not configured' when the config is incomplete", async () => {
    setSettings({ SMTP_HOST: "127.0.0.1" });
    await expect(
      sendEmailSmtp({ to: "x@example.com", subject: "Nope", text: "Nope" }),
    ).rejects.toThrow(/SMTP not configured/);
    expect(captured).toHaveLength(0);
  });

  it(
    "fails visibly (never fake success) when the SMTP server is unreachable",
    async () => {
      setSettings({ ...sinkSettings(), SMTP_PORT: "1" });
      const err = await sendEmail({
        apiKey: null,
        from: "Que <noreply@fake.local>",
        to: "nobody@example.com",
        subject: "Must fail",
        text: "Must fail",
      }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toMatch(/All configured email transports failed/);
      expect((err as Error).message).toMatch(/smtp/i);
      expect(captured).toHaveLength(0);
    },
    15_000,
  );
});
