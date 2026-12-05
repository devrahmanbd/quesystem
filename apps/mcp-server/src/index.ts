/**
 * QUE MCP Server — Entry Point
 *
 * Supports two transport modes:
 * - stdio: for Claude Desktop, Cursor, VS Code (local self-hosted)
 * - http: Streamable HTTP for hosted deployment (mcp.que.qubickle.com-style)
 *
 * Both modes share the same tool registry, auth layer, and rate limiting.
 */

import { startStdioServer } from "./transport/stdio.js";
import { startHttpServer } from "./transport/http.js";
import { validateApiKey, type ApiKeyInfo } from "./auth.js";

// --- CLI ---

function parseArgs(): { mode: "stdio" | "http"; port: number; apiKey: string; apiUrl: string } {
  const args = process.argv.slice(2);
  let mode: "stdio" | "http" = "stdio";
  let port = 4322;
  let apiKey = process.env.QUE_API_KEY ?? "";
  let apiUrl = process.env.QUE_API_URL ?? "http://localhost:4321";

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--mode":
        mode = (args[++i] as "stdio" | "http") ?? "stdio";
        break;
      case "--port":
        port = parseInt(args[++i] ?? "4322", 10);
        break;
      case "--api-key":
        apiKey = args[++i] ?? "";
        break;
      case "--api-url":
        apiUrl = args[++i] ?? "http://localhost:4321";
        break;
      case "--help":
        console.log(`
QUE MCP Server v1.0.0

Usage:
  node dist/index.js --mode stdio --api-key <que_live_...>
  node dist/index.js --mode http --port 4322 --api-key <que_live_...>

Options:
  --mode <stdio|http>   Transport mode (default: stdio)
  --port <number>       HTTP port (default: 4322)
  --api-key <string>    QUE API key (or set QUE_API_KEY env var)
  --api-url <url>       QUE API base URL (default: http://localhost:4321)
  --help                Show this help
        `);
        process.exit(0);
    }
  }

  return { mode, port, apiKey, apiUrl };
}

async function main(): Promise<void> {
  const config = parseArgs();

  // Validate API key at startup (fast-fail if invalid)
  const keyInfo = await validateApiKey(config.apiKey, config.apiUrl);

  if (!keyInfo.valid) {
    console.error(`[mcp-server] Invalid API key: ${keyInfo.reason}`);
    process.exit(1);
  }

  console.error(
    `[mcp-server] API key validated: ${keyInfo.companySlug} (scopes: ${keyInfo.scopes.join(", ")})`,
  );

  switch (config.mode) {
    case "stdio":
      await startStdioServer(keyInfo, config.apiUrl);
      break;
    case "http":
      await startHttpServer(keyInfo, config.apiUrl, config.port);
      break;
  }
}

main().catch((err) => {
  console.error("[mcp-server] Fatal error:", err);
  process.exit(1);
});
