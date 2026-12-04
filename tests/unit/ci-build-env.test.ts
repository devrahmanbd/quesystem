import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "que-build-env-"));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe("disposable Supabase configuration", () => {
  it("accepts only loopback provider status and uses the same origin for the browser", () => {
    const output = join(directory, "github-env");
    const command = "scripts/ci/export-supabase-env.mjs";
    const input = {
      API_URL: "http://127.0.0.1:54321",
      ANON_KEY: "synthetic_anon",
      SERVICE_ROLE_KEY: "synthetic_service",
    };
    const environment = { GITHUB_ENV: output };

    const denied = spawnSync(process.execPath, [command], {
      input: JSON.stringify({ ...input, API_URL: "https://example.invalid" }),
      env: environment,
    });
    expect(denied.status).toBe(1);

    execFileSync(process.execPath, [command], {
      input: JSON.stringify(input),
      env: environment,
    });
    expect(readFileSync(output, "utf8")).toContain("SUPABASE_URL=http://127.0.0.1:54321\n");
    expect(readFileSync(output, "utf8")).toContain("VITE_SUPABASE_URL=http://127.0.0.1:8080\n");
  });

  it("reads the external build file, preserves process precedence and ignores private keys", () => {
    const filename = join(directory, "external.env");
    writeFileSync(
      filename,
      [
        "VITE_SUPABASE_URL=https://file.example.invalid",
        "VITE_SUPABASE_PUBLISHABLE_KEY=synthetic_publishable",
        "VITE_SUPABASE_PROJECT_ID=fixture",
        "SUPABASE_SERVICE_ROLE_KEY=synthetic_private",
      ].join("\n"),
    );
    const result = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "import {loadPublicBuildEnvironment} from './scripts/build-env.mjs';" +
          "loadPublicBuildEnvironment(process.cwd());" +
          "console.log(JSON.stringify(process.env));",
      ],
      {
        env: { QUE_BUILD_ENV_FILE: filename, VITE_SUPABASE_URL: "https://process.example.invalid" },
        encoding: "utf8",
      },
    );
    expect(JSON.parse(result)).toMatchObject({
      VITE_SUPABASE_URL: "https://process.example.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "synthetic_publishable",
      VITE_SUPABASE_PROJECT_ID: "fixture",
    });
    expect(JSON.parse(result)).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("fails when an explicitly configured build file cannot be read", () => {
    const result = spawnSync(process.execPath, ["scripts/verify-production-build-env.mjs"], {
      env: { QUE_BUILD_ENV_FILE: join(directory, "missing.env") },
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Unable to read the selected build environment file.");
  });
});
