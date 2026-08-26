/**
 * Compatibility facade for existing consumers. Phase 1 capability policy is
 * defined in `capability-registry.ts`; this module must not grow an
 * independent route-to-permission map.
 */
import {
  AUTHENTICATED_ROUTE_POLICIES,
  capabilityRequirementForPath,
  type CapabilityRequirement,
} from "@/lib/capability-registry";

export const ROUTE_PERMISSIONS = AUTHENTICATED_ROUTE_POLICIES.flatMap((policy) =>
  policy.kind === "capability" ? [{ prefix: policy.prefix, permission: policy.requirement }] : [],
);

export function permissionForPath(pathname: string): CapabilityRequirement | null {
  return capabilityRequirementForPath(pathname);
}
