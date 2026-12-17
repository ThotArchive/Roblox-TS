import { arrayIncludes } from "@rbx/core-lib";
import { parseInt } from "@rbx/core-lib/number";

export type InstallState = "installed" | "not-installed" | "unknown";

/** How a launch was labeled. A `no-label` launch changes nothing. */
export type Outcome = "confirmed" | "miss" | "no-label";

export const installStates: readonly InstallState[] = ["installed", "not-installed", "unknown"];

/** The decoded cookie value. `updatedAt` is in Unix seconds. */
export type StoredPrediction = {
  state: InstallState;
  updatedAt: number;
};

const VERSION = "v2";

// Digits only, so "1e9", "-1", "0x1" and "" don't parse.
const parseTimestamp = (value: string): number | null => {
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const timestamp = parseInt(value);
  return timestamp != null && Number.isSafeInteger(timestamp) ? timestamp : null;
};

/** `v2.<state>.<updatedAtUnixSec>` */
export const encode = ({ state, updatedAt }: StoredPrediction): string =>
  `${VERSION}.${state}.${updatedAt}`;

/** Returns `null` for anything that isn't exactly a v2 value. */
export const decode = (value: string): StoredPrediction | null => {
  const parts = value.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [version = "", state, updatedAtText = ""] = parts;
  const updatedAt = parseTimestamp(updatedAtText);
  if (version !== VERSION || !arrayIncludes(installStates, state) || updatedAt == null) {
    return null;
  }
  return { state, updatedAt };
};
