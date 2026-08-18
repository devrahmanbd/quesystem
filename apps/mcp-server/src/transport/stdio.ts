/**
 * QUE MCP Server — Stdio Transport
 *
 * JSON-RPC 2.0 over stdio (NDJSON format).
 * Used by Claude Desktop, Cursor, VS Code MCP configurations.
 */

import type { ApiKeyInfo } from "../auth.js";
import { findTool, TOOLS } from "../registry.js";
import { hasAllScopes } from "../auth.js";
import { checkRateLimit, getRateLimitInfo } from "../rate-limit.js";

const SERVER_INFO = {
  name: "que-mcp-server",
  version: "1.0.0",
  capabilities: { tools: {} },
};

// --- Protocol ---

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number | string;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

// --- Stdio Server ---

export async function startStdioServer(
  keyInfo: ApiKeyInfo,
  apiUrl: string,
): Promise<void> {
  console.error("[mcp-stdio] Server started, reading from stdin...");

  let buffer = "";

  const processLine = async (line: string): Promise<void> => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let request: JsonRpcRequest;
    try {
      request = JSON.parse(trimmed) as JsonRpcRequest;
    } catch {
      sendResponse({
        jsonrpc: "2.0",
        id: "unknown",
        error: { code: -32700, message: "Parse error" },
      });
      return;
    }

    const response = await handleRequest(request, keyInfo, apiUrl);
    sendResponse(response);
  };

  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk: string) => {
    buffer += chunk;

    // Process complete lines
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? ""; // Keep incomplete line in buffer

    for (const line of lines) {
      void processLine(line);
    }
  });

  process.stdin.on("end", () => {
    // Process remaining buffer
    if (buffer.trim()) {
      void processLine(buffer);
    }
    process.exit(0);
  });

  // Keep alive
  await new Promise(() => {}); // Never resolves — server runs until stdin closes
}

function sendResponse(response: JsonRpcResponse): void {
  const line = JSON.stringify(response) + "\n";
  process.stdout.write(line);
}

async function handleRequest(
  request: JsonRpcRequest,
  keyInfo: ApiKeyInfo,
  apiUrl: string,
): Promise<JsonRpcResponse> {
  switch (request.method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id: request.id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: SERVER_INFO.capabilities,
          serverInfo: { name: SERVER_INFO.name, version: SERVER_INFO.version },
        },
      };

    case "initialized":
      // No response needed for notifications
      return { jsonrpc: "2.0", id: request.id };

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id: request.id,
        result: {
          tools: getAllToolDescriptors(),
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
  request: JsonRpcRequest,
  keyInfo: ApiKeyInfo,
  apiUrl: string,
): Promise<JsonRpcResponse> {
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
        code: -32000 + 429,
        message: `Rate limited. Retry after ${retryAfter}s.`,
        data: { tool: toolName, retryAfter },
      },
    };
  }

  // Execute tool
  try {
    const result = await tool.handler(
      params.arguments ?? {},
      keyInfo,
      apiUrl,
    );

    // Audit log — log to stderr for now (in production, would call the API v1 audit endpoint)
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

function getAllToolDescriptors(): { name: string; description: string; inputSchema: Record<string, unknown> }[] {
  return TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
}

function maskApiKey(key: string): string {
  if (key.length <= 12) return "***";
  return key.slice(0, 8) + "..." + key.slice(-4);
}
