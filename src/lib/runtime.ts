/**
 * Dual-target runtime flag (M1). `worker` = Cloudflare/workerd (default,
 * Lovable hosting), `node` = self-hosted Node build (`bun run build:node`).
 * Read inside handlers only — env is injected per request on Workers.
 */
export type Runtime = "node" | "worker";

export function currentRuntime(): Runtime {
  return (process.env.RUNTIME as Runtime | undefined) === "node" ? "node" : "worker";
}

export const isNodeRuntime = () => currentRuntime() === "node";
export const isWorkerRuntime = () => currentRuntime() === "worker";
