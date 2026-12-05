/**
 * Production build configuration gate.
 *
 * Vite embeds VITE_* values into browser assets during `vite build`; providing
 * them only when the container starts leaves client-side Supabase initialization
 * permanently blank. Fail before output generation so an invalid image cannot
 * pass Docker build and later surface as browser console errors.
 */
import { loadPublicBuildEnvironment, requiredPublicBuildVariables } from "./build-env.mjs";

loadPublicBuildEnvironment(process.cwd());

const missing = requiredPublicBuildVariables.filter((name) => !process.env[name]?.trim());

if (missing.length > 0) {
  console.error(
    `[verify-production-build-env] Refusing production build: missing ${missing.join(", ")}. ` +
      "Supply these as Docker build arguments (or Compose build.args), or through QUE_BUILD_ENV_FILE, because Vite embeds them into browser assets.",
  );
  process.exit(1);
}

console.info(
  `[verify-production-build-env] verified ${requiredPublicBuildVariables.length} required VITE_* build variables`,
);
