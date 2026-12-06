/**
 * Declarative Plugin Manifest & Safe Sandbox Registry
 *
 * Defines the contract for community plugins and third-party extensions.
 * Validates `que.plugin.json` manifests to ensure plugins adhere to
 * sandboxed boundaries without exposing server-function internals or
 * enabling arbitrary code execution on SSR renders.
 */

import { z } from "zod";

export const PLUGIN_MANIFEST_SPEC_VERSION = "1.0.0" as const;

export const PluginPermissionSchema = z.enum([
  "content:read",
  "content:write",
  "bookings:read",
  "bookings:write",
  "availability:read",
  "customers:read",
  "webhooks:receive",
  "theme:extend",
]);

export type PluginPermission = z.infer<typeof PluginPermissionSchema>;

export const PluginCustomBlockSchema = z.object({
  type: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Block type must be lowercase alphanumeric with hyphens"),
  label: z.string().min(1).max(60),
  description: z.string().max(200).optional(),
  category: z.enum(["layout", "content", "commerce", "social", "utility"]).default("utility"),
  defaultProps: z.record(z.string(), z.unknown()).default({}),
});

export type PluginCustomBlock = z.infer<typeof PluginCustomBlockSchema>;

export const PluginManifestSchema = z.object({
  specVersion: z.literal(PLUGIN_MANIFEST_SPEC_VERSION).default(PLUGIN_MANIFEST_SPEC_VERSION),
  id: z
    .string()
    .min(3)
    .max(80)
    .regex(
      /^[a-z0-9-]+(\.[a-z0-9-]+)+$/,
      "Plugin ID must be reverse-DNS format (e.g. com.example.myplugin)",
    ),
  name: z.string().min(2).max(60),
  version: z
    .string()
    .regex(/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/, "Version must be valid SemVer (e.g. 1.0.0)"),
  description: z.string().min(5).max(300),
  author: z.object({
    name: z.string().min(1).max(60),
    url: z.string().url().optional(),
    email: z.string().email().optional(),
  }),
  permissions: z.array(PluginPermissionSchema).default([]),
  blocks: z.array(PluginCustomBlockSchema).default([]),
  webhooks: z.array(z.string().min(3).max(60)).default([]),
  homepage: z.string().url().optional(),
  license: z.string().max(20).default("MIT"),
});

export type PluginManifest = z.infer<typeof PluginManifestSchema>;

export interface PluginValidationResult {
  valid: boolean;
  manifest?: PluginManifest;
  errors?: string[];
}

/**
 * Validates a candidate plugin manifest payload.
 */
export function validatePluginManifest(raw: unknown): PluginValidationResult {
  const result = PluginManifestSchema.safeParse(raw);
  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`),
    };
  }
  return {
    valid: true,
    manifest: result.data,
  };
}

/**
 * Checks if a plugin is granted a specific capability.
 */
export function hasPluginPermission(manifest: PluginManifest, perm: PluginPermission): boolean {
  return manifest.permissions.includes(perm);
}
