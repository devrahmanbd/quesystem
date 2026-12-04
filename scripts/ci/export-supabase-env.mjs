import { appendFileSync, readFileSync } from "node:fs";

let config;
try {
  config = JSON.parse(readFileSync(0, "utf8"));
} catch {
  throw new Error("Supabase status did not return valid JSON.");
}

const { API_URL: api, ANON_KEY: publishable, SERVICE_ROLE_KEY: service } = config;
if (api !== "http://127.0.0.1:54321") {
  throw new Error("Supabase status did not identify the local CI API.");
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
  VITE_SUPABASE_URL: "http://127.0.0.1:8080",
  VITE_SUPABASE_PUBLISHABLE_KEY: publishable,
  VITE_SUPABASE_PROJECT_ID: "que-ci-local",
  SUPABASE_URL: api,
  SUPABASE_PUBLISHABLE_KEY: publishable,
  SUPABASE_SERVICE_ROLE_KEY: service,
  SUPABASE_PROJECT_ID: "que-ci-local",
  PORT: "8080",
  HOST: "127.0.0.1",
  BASE_URL: "http://127.0.0.1:8080",
};
appendFileSync(
  process.env.GITHUB_ENV,
  Object.entries(environment)
    .map(([key, value]) => `${key}=${value}\n`)
    .join(""),
);
