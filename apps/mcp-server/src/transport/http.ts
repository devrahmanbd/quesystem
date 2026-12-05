/**
 * QUE MCP Server — Streamable HTTP Transport
 *
 * JSON-RPC 2.0 over HTTP POST /mcp.
 * Used for hosted deployment (mcp.que.qubickle.com-style).
 *
 * MCP 2025-03-26 Streamable HTTP spec:
 * - Client sends JSON-RPC via POST
 * - Server responds with JSON-RPC result directly (or SSE stream for notifications)
 * - Session management via Mcp-Session-Id header
 */

import http from "node:http";
import crypto from "node:crypto";
import type { ApiKeyInfo } from "../auth.js";
import { findTool, TOOLS } from "../registry.js";
import { hasAllScopes } from "../auth.js";
import { checkRateLimit, getRateLimitInfo } from "../rate-limit.js";

const SERVER_INFO = {
  name: "que-mcp-server",
  version: "1.0.0",
  capabilities: { tools: {} },
};

// --- Session Store ---

const sessions = new Map<string, { createdAt: number; lastActive: number }>();
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

// --- HTTP Server ---

export async function startHttpServer(
  keyInfo: ApiKeyInfo,
  apiUrl: string,
  port: number,
): Promise<void> {
  const server = http.createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/mcp") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
      return;
    }

    // Read body
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks).toString("utf8");

    let request: {
      jsonrpc: string;
      id: number | string;
      method: string;
      params?: Record<string, unknown>;
    };
    try {
      request = JSON.parse(body);
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        }),
      );
      return;
    }

    const response = await handleMcpRequest(request, keyInfo, apiUrl, req.headers);

    res.writeHead(200, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Session-Id",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    });
    res.end(JSON.stringify(response));
  });

  server.listen(port, () => {
    console.error(`[mcp-http] Server listening on port ${port}`);
    console.error(`[mcp-http] Endpoint: POST http://localhost:${port}/mcp`);
  });

  // Keep alive
  await new Promise(() => {});
}

async function handleMcpRequest(
  request: {
    jsonrpc: string;
    id: number | string;
    method: string;
    params?: Record<string, unknown>;
  },
  keyInfo: ApiKeyInfo,
  apiUrl: string,
  headers: Record<string, string | string[] | undefined>,
): Promise<unknown> {
  switch (request.method) {
    case "initialize": {
      const sessionId = crypto.randomUUID();
      sessions.set(sessionId, { createdAt: Date.now(), lastActive: Date.now() });

      return {
        jsonrpc: "2.0",
        id: request.id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: SERVER_INFO.capabilities,
          serverInfo: { name: SERVER_INFO.name, version: SERVER_INFO.version },
          meta: { mcpSessionId: sessionId },
        },
      };
    }

    case "initialized":
      return { jsonrpc: "2.0", id: request.id };

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id: request.id,
        result: {
          tools: TOOLS.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        },
      };

    case "tools/call":
      return await handleToolCall(request, keyInfo, apiUrl);

    default:
      return {
        jsonrpc: "2.0",
        id: request.id,
        error: { code: -32601, message: `Method not found: ${request.method}` },
      };
  }
}

async function handleToolCall(
  request: {
    jsonrpc: string;
    id: number | string;
    method: string;
    params?: Record<string, unknown>;
  },
  keyInfo: ApiKeyInfo,
  apiUrl: string,
): Promise<unknown> {
  const params = (request.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
  const toolName = params.name;

  if (!toolName) {
    return {
      jsonrpc: "2.0",
      id: request.id,
      error: { code: -32602, message: "Missing tool name" },
    };
  }

  const tool = findTool(toolName);
  if (!tool) {
    return {
      jsonrpc: "2.0",
      id: request.id,
      error: { code: -32602, message: `Unknown tool: ${toolName}` },
    };
  }

  // Check scopes
  if (tool.requiredScopes.length > 0 && !hasAllScopes(keyInfo.scopes, tool.requiredScopes)) {
    return {
      jsonrpc: "2.0",
      id: request.id,
      error: {
        code: -32603,
        message: `Scope denied: key lacks ${tool.requiredScopes.join(", ")} (has: ${keyInfo.scopes.join(", ")})`,
        data: { tool: toolName, required: tool.requiredScopes, held: keyInfo.scopes },
      },
    };
  }

  // Check rate limit
  const retryAfter = checkRateLimit(keyInfo.apiKey, toolName, tool.rateLimitTier);
  if (retryAfter !== null) {
    return {
      jsonrpc: "2.0",
      id: request.id,
      error: {
        code: 429,
        message: `Rate limited. Retry after ${retryAfter}s.`,
        data: { tool: toolName, retryAfter },
      },
    };
  }

  // Execute tool
  try {
    const result = await tool.handler(params.arguments ?? {}, keyInfo, apiUrl);

    // Audit log
    console.error(
      `[mcp-audit] tool=${toolName} company=${keyInfo.companySlug} key=${maskApiKey(keyInfo.apiKey)} ts=${new Date().toISOString()}`,
    );

    return {
      jsonrpc: "2.0",
      id: request.id,
      result: {
        content: [
          {
            type: "text",
            text: typeof result === "string" ? result : JSON.stringify(result, null, 2),
          },
        ],
        rateLimit: getRateLimitInfo(keyInfo.apiKey, toolName, tool.rateLimitTier),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    const httpStatus = (error as { httpStatus?: number }).httpStatus ?? 500;

    return {
      jsonrpc: "2.0",
      id: request.id,
      error: {
        code: httpStatus >= 400 ? httpStatus : -32603,
        message,
      },
    };
  }
}

function maskApiKey(key: string): string {
  if (key.length <= 12) return "***";
  return key.slice(0, 8) + "..." + key.slice(-4);
}
