import { createFireTelemetryCounter } from "@rbx/web-telemetry/v2/fire";

const playButtonCounter = createFireTelemetryCounter("PlayButton");

export type TPlayOnWebSource =
  | "playOnWebButton"
  | "playOnWebOverflowMenu"
  | "magicPlayButton"
  | "playOnWebFallbackDialog"
  | "wasmRedirectDialog";

// Counter names are sent as PlayButton_{name} via web-telemetry
export const playOnWebTelemetryCounters = {
  impression: "PlayOnWebImpression",
  click: "PlayOnWebClick",
};

export const firePlayOnWebImpressionCounter = (source: TPlayOnWebSource): void => {
  playButtonCounter(playOnWebTelemetryCounters.impression, { source });
};

export const firePlayOnWebClickCounter = (source: TPlayOnWebSource): void => {
  playButtonCounter(playOnWebTelemetryCounters.click, { source });
};
