// Storage adapter — S3/MinIO presigned URLs when configured, otherwise the
// existing Supabase storage bucket.

function s3Config() {
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  const key = process.env.S3_ACCESS_KEY_ID;
  const secret = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !key || !secret) return null;
  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    bucket,
    key,
    secret,
    region: process.env.S3_REGION ?? "us-east-1",
  };
}

export function storageDriver(): "s3" | "supabase" {
  return s3Config() ? "s3" : "supabase";
}

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
}
function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

/** SigV4 presigned GET/PUT URL for MinIO or any S3-compatible endpoint. */
export async function presignUrl(
  path: string,
  method: "GET" | "PUT" = "GET",
  expiresSec = 900,
): Promise<string | null> {
  const cfg = s3Config();
  if (!cfg) return null;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const host = new URL(cfg.endpoint).host;
  const canonicalUri = `/${cfg.bucket}/${path.replace(/^\/+/, "")}`;
  const params = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.key}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresSec),
    "X-Amz-SignedHeaders": "host",
  });
  params.sort();
  const canonicalRequest = [
    method,
    canonicalUri,
    params.toString(),
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");
  let signing: ArrayBuffer | Uint8Array = new TextEncoder().encode(`AWS4${cfg.secret}`);
  for (const part of [dateStamp, cfg.region, "s3", "aws4_request"]) {
    signing = await hmac(signing, part);
  }
  const signature = hex(await hmac(signing, stringToSign));
  return `${cfg.endpoint}${canonicalUri}?${params.toString()}&X-Amz-Signature=${signature}`;
}

/** Signed URL for an object, using whichever driver is configured. */
export async function signedObjectUrl(path: string, expiresSec = 900): Promise<string | null> {
  if (storageDriver() === "s3") return presignUrl(path, "GET", expiresSec);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await (supabaseAdmin as any).storage
    .from(process.env.SUPABASE_STORAGE_BUCKET ?? "media")
    .createSignedUrl(path, expiresSec);
  return data?.signedUrl ?? null;
}