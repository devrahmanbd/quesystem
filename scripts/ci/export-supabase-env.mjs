import { appendFileSync, readFileSync } from "node:fs";

let config;
try {
  config = JSON.parse(readFileSync(0, "utf8"));
} catch {
  throw new Error("Supabase status did not return valid JSON.");
}

const { API_URL: api, ANON_KEY: publishable, SERVICE_ROLE_KEY: service } = config;
// Ports default to the release gate's disposable stack (Supabase API
// 54321, app proxy 8080); local disposable runs may override them.
// The API must still be the exact loopback target — never a remote,
// staging, or production endpoint.
const apiPort = process.env.QUE_SUPABASE_PORT || "54321";
const proxyPort = process.env.QUE_PROXY_PORT || "8080";
if (api !== `http://127.0.0.1:${apiPort}`) {
  throw new Error("Supabase status did not identify the local disposable API.");
}
for (const [name, value] of [
  ["ANON_KEY", publishable],
  ["SERVICE_ROLE_KEY", service],
]) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_.-]+$/.test(value)) {
    throw new Error(`Supabase status omitted the local ${name}.`);
  }
  console.log(`::add-mask::${value}`);
}
const environment = {
  VITE_SUPABASE_URL: `http://127.0.0.1:${proxyPort}`,
  VITE_SUPABASE_PUBLISHABLE_KEY: publishable,
  VITE_SUPABASE_PROJECT_ID: "que-ci-local",
  SUPABASE_URL: api,
  SUPABASE_PUBLISHABLE_KEY: publishable,
  SUPABASE_SERVICE_ROLE_KEY: service,
  SUPABASE_PROJECT_ID: "que-ci-local",
  PORT: proxyPort,
  HOST: "127.0.0.1",
  BASE_URL: `http://127.0.0.1:${proxyPort}`,
};
appendFileSync(
  process.env.GITHUB_ENV || process.env.QUE_DISPOSABLE_ENV_FILE || "/dev/stdout",
  Object.entries(environment)
    .map(([key, value]) => `${key}=${value}\n`)
    .join(""),
);
