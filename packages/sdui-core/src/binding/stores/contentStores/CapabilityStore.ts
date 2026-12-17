import {
  Capability,
  CapabilitySchema,
} from "@rbx/service-contracts-proto/roblox/apppageplatform/shared/v1beta1/capability_pb.js";
import { UnkeyedStore } from "../UnkeyedStore";

/** Content-type key under which client capabilities are registered on the data binder. */
export const CAPABILITY_CONTENT_TYPE = "capability";

export type CapabilityData = Record<string, boolean>;

const CAPABILITY_NAME_BY_VALUE = new Map<number, string>(
  CapabilitySchema.values.map(entry => [entry.number, entry.name]),
);

function buildCapabilityRecord(enabledCapabilities?: readonly Capability[]): CapabilityData {
  const record: CapabilityData = {};
  if (!enabledCapabilities) return record;
  for (const cap of enabledCapabilities) {
    if (cap === Capability.INVALID) continue;
    const name = CAPABILITY_NAME_BY_VALUE.get(cap);
    if (name !== undefined) {
      record[name] = true;
    }
  }
  return record;
}

/**
 * Exposes client-supported `Capability` flags to SDUI template conditions
 * under `capability.<CAPABILITY_*>` (mirroring lua-apps' capability store).
 *
 * - No `enabledCapabilities`: returns the canonical empty singleton via
 *   `getInstance()`.
 * - With `enabledCapabilities`: constructs a per-surface store seeded with the
 *   exact proto enum names advertised by that surface so unrelated pages are
 *   not affected.
 */
export class CapabilityStore extends UnkeyedStore<CapabilityData> {
  constructor(enabledCapabilities?: readonly Capability[]) {
    const seed = () => buildCapabilityRecord(enabledCapabilities);
    super({ initial: seed(), reseed: seed });
  }
}
