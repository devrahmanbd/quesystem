import { execFileSync } from "node:child_process";

const tracePath = process.argv[2];

if (!tracePath) {
  console.error("Usage: node scripts/inspect-playwright-trace.mjs <trace.zip>");
  process.exit(1);
}

function readArchiveEntry(entry) {
  return execFileSync("unzip", ["-p", tracePath, entry], { encoding: "utf8" });
}

function parseJsonLines(content) {
  return content
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

function redactUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "[unparseable URL]";
  }
}

const network = parseJsonLines(readArchiveEntry("0-trace.network"));
const trace = parseJsonLines(readArchiveEntry("0-trace.trace"));
const relevantRequests = network
  .filter((entry) => entry.type === "resource-snapshot")
  .map((entry) => entry.snapshot)
  .filter((snapshot) => snapshot?.request?.url)
  .filter((snapshot) => {
    const url = snapshot.request.url;
    return /supabase|\/api\/|_serverFn|server-fn/i.test(url);
  })
  .map((snapshot) => ({
    method: snapshot.request.method,
    url: redactUrl(snapshot.request.url),
    status: snapshot.response?.status ?? null,
    failure: snapshot._failureText ?? null,
  }));

const consoleMessages = trace
  .filter((entry) => entry.type === "console")
  .filter((entry) => ["error", "warning"].includes(entry.messageType))
  .map((entry) => ({
    level: entry.messageType,
    text: String(entry.text ?? "").replace(/https?:\/\/\S+/g, "[URL redacted]"),
  }));

console.log(
  JSON.stringify(
    {
      requests: relevantRequests,
      console: consoleMessages,
    },
    null,
    2,
  ),
);
