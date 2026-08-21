/**
 * Production build configuration gate.
 *
 * Vite embeds VITE_* values into browser assets during `vite build`; providing
 * them only when the container starts leaves client-side Supabase initialization
 * permanently blank. Fail before output generation so an invalid image cannot
 * pass Docker build and later surface as browser console errors.
 */
const required = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_PROJECT_ID",
];

const missing = required.filter((name) => !process.env[name]?.trim());

if (missing.length > 0) {
  console.error(
    `[verify-production-build-env] Refusing production build: missing ${missing.join(", ")}. ` +
      "Supply these as Docker build arguments (or Compose build.args) because Vite embeds them into browser assets.",
  );
  process.exit(1);
}

console.info(`[verify-production-build-env] verified ${required.length} required VITE_* build variables`);
