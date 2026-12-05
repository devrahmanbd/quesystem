/**
 * Dual-Write Compatibility Adapters (Track 3: Phase 13.2)
 *
 * Provides safe application-layer abstraction for zero-downtime database evolution:
 * - Ensures Blue (v1) and Green (v2) instances can run concurrently against the
 *   same database without schema or write conflicts.
 * - Handles dual-writing to primary and evolutionary fields simultaneously.
 * - Manages read-switching fallback (reads evolutionary field if present; falls back to legacy field).
 */

export interface DualFieldMapping<TLegacy, TEvolutionary> {
  legacyField: string;
  evolutionaryField: string;
  serializeToEvolutionary?: (val: TLegacy) => TEvolutionary;
  deserializeFromEvolutionary?: (val: TEvolutionary) => TLegacy;
}

export type MigrationPhase =
  "phase_1_expand" | "phase_2_dual_write" | "phase_3_switch_read" | "phase_4_contract";

/**
 * Transforms an entity write payload based on the active migration phase.
 */
export function applyDualWrite<T extends Record<string, unknown>>(
  payload: T,
  mapping: DualFieldMapping<unknown, unknown>,
  phase: MigrationPhase = "phase_2_dual_write",
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...payload };
  const { legacyField, evolutionaryField, serializeToEvolutionary } = mapping;

  const hasLegacy = Object.prototype.hasOwnProperty.call(payload, legacyField);
  const hasEvolutionary = Object.prototype.hasOwnProperty.call(payload, evolutionaryField);

  switch (phase) {
    case "phase_1_expand":
    case "phase_2_dual_write": {
      // Write to both fields so both Blue and Green containers find their expected columns
      if (hasLegacy && !hasEvolutionary) {
        result[evolutionaryField] = serializeToEvolutionary
          ? serializeToEvolutionary(payload[legacyField])
          : payload[legacyField];
      } else if (hasEvolutionary && !hasLegacy) {
        result[legacyField] = payload[evolutionaryField];
      }
      break;
    }

    case "phase_3_switch_read": {
      // Still write to both, but evolutionary field is primary
      if (hasEvolutionary && !hasLegacy) {
        result[legacyField] = payload[evolutionaryField];
      } else if (hasLegacy && !hasEvolutionary) {
        result[evolutionaryField] = serializeToEvolutionary
          ? serializeToEvolutionary(payload[legacyField])
          : payload[legacyField];
      }
      break;
    }

    case "phase_4_contract": {
      // Legacy field is deprecated/dropped; strip it from write payloads
      delete result[legacyField];
      break;
    }
  }

  return result;
}

/**
 * Resolves a field value from an entity read record across migration phases.
 */
export function readCoalescedField<TValue>(
  record: Record<string, unknown>,
  mapping: DualFieldMapping<unknown, unknown>,
  phase: MigrationPhase = "phase_3_switch_read",
): TValue {
  const { legacyField, evolutionaryField, deserializeFromEvolutionary } = mapping;

  if (phase === "phase_1_expand" || phase === "phase_2_dual_write") {
    // Legacy is preferred for stable fleet; fallback to evolutionary
    if (record[legacyField] !== undefined && record[legacyField] !== null) {
      return record[legacyField] as TValue;
    }
    const evoVal = record[evolutionaryField];
    return (deserializeFromEvolutionary ? deserializeFromEvolutionary(evoVal) : evoVal) as TValue;
  }

  // Phase 3 & Phase 4: Evolutionary is preferred; fallback to legacy
  if (record[evolutionaryField] !== undefined && record[evolutionaryField] !== null) {
    const evoVal = record[evolutionaryField];
    return (deserializeFromEvolutionary ? deserializeFromEvolutionary(evoVal) : evoVal) as TValue;
  }

  return record[legacyField] as TValue;
}
