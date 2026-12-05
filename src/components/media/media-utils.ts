/** Shared media helpers (pure functions, no components). */

export function mediaProxyUrl(storagePath: string): string {
  if (!storagePath) return "";
  return `/api/public/m/${storagePath}`;
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}
