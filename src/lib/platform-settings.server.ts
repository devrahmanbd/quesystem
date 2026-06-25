// Server-only helper to read runtime platform settings with a short cache.
// Falls back to process.env when the DB has no value.
// Real-time: TTL is 10 seconds so changes propagate within a few requests.

type CacheEntry = { value: string | null; expires: number };
const cache = new Map<string, CacheEntry>();
const TTL_MS = 10_000;

export async function getPlatformSetting(key: string): Promise<string | null> {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && hit.expires > now) return hit.value;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("platform_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    const value = (data?.value as string | undefined) ?? process.env[key] ?? null;
    cache.set(key, { value, expires: now + TTL_MS });
    return value;
  } catch {
    return process.env[key] ?? null;
  }
}

export function invalidatePlatformSetting(key?: string) {
  if (key) cache.delete(key);
  else cache.clear();
}
