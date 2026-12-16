import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";

const connectionSchema = z.object({
  url: z.string(),
  home: z.string().nullable(),
  username: z.string().nullable(),
  password: z.string().nullable(),
});

type Connection = z.infer<typeof connectionSchema>;
type Scope = { companyId: string; feedId: string };

function key() {
  const encoded = process.env.CALENDAR_FEED_ENCRYPTION_KEY ?? "";
  const decoded = Buffer.from(encoded, "base64");
  if (decoded.length !== 32 || decoded.toString("base64") !== encoded) {
    throw new Error("Calendar connection encryption is unavailable.");
  }
  return decoded;
}

function context(scope: Scope) {
  return Buffer.from(JSON.stringify(["que/calendar-feed/v1", scope.companyId, scope.feedId]));
}

function safeUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.replace(/^webcal:/i, "https:"));
  } catch {
    throw new Error("Calendar connection URL is invalid.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error("Calendar connection URL is invalid.");
  }
  return url.href;
}

export function sealCalendarConnection(connection: Connection, scope: Scope) {
  const payload = {
    ...connection,
    url: safeUrl(connection.url),
    home: connection.home ? safeUrl(connection.home) : null,
  };
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(context(scope));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  return "v1:" + Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64");
}

export function openCalendarConnection(stored: string | null, scope: Scope): Connection {
  if (!stored?.startsWith("v1:")) throw new Error("Reconnect this calendar feed to sync it.");
  const encryptionKey = key();
  try {
    const data = Buffer.from(stored.slice(3), "base64");
    if (data.length <= 28) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey, data.subarray(0, 12));
    decipher.setAAD(context(scope));
    decipher.setAuthTag(data.subarray(12, 28));
    const plaintext = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
    return connectionSchema.parse(JSON.parse(plaintext.toString("utf8")));
  } catch {
    throw new Error("Calendar connection could not be opened.");
  }
}
