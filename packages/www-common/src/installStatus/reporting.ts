import environmentUrls from "@rbx/environment-urls";
import { window } from "@rbx/core-lib/browser";
import { Configuration, Tracker } from "@rbx/event-stream";
import { createFireTelemetryCounter } from "@rbx/web-telemetry/v2/fire";
import {
  type AppShellHost,
  createAppShellTracker,
  type TrackAppShellCounter,
} from "../appShell/observability/host";
import { observabilityRegistry } from "../appShell/observability/index";
import { getBrowserTrackerId, getGuestId, getSessionId } from "../browserTracker";
import { getDeviceClient } from "../device/getDeviceClient";
import type { AppRunningCheckEvent } from "./appRunning";
import {
  type InstallPrediction,
  type InstallPredictionWrite,
  onInstallPredictionWritten,
} from "./prediction";
import {
  type FallbackDialogActionEvent,
  type LaunchOutcomeEvent,
  type InstallClickEvent,
  type InstallStatusTelemetry,
  setInstallStatusTelemetry,
} from "./telemetry";

// Every property is an enum, a count, a duration or an existing ID (the join attempt ID and the
// browser ID); only state and its age come from the install-status cookie. The OS and device type
// come from device-meta. Unmapped www events land in events_parquet.
type EventProperties = Record<string, string | number | boolean | undefined>;

const CONTEXT = "installStatus";

let tracker: Tracker | null = null;
const getTracker = (): Tracker => {
  tracker ??= new Tracker(
    new Configuration({ baseUrl: `https://ecsv2.${environmentUrls.domain}/www` }),
  );
  return tracker;
};

// Launch status is stored per browser ID, and miss noise follows a browser's misses to its later
// launches, so every event names it. The tracker doesn't add it as a field.
const withBrowserId = (properties: EventProperties): EventProperties => {
  const browserId = getBrowserTrackerId();
  return browserId === false ? properties : { ...properties, btid: browserId };
};

// Launches are observed on every platform, but only the Windows and Mac clients post
// client-status, so every event names the device for analysis to filter by. Both hosts render it
// into device-meta. Without it, the event still goes out.
const withDevice = (properties: EventProperties): EventProperties => {
  try {
    const { operatingSystem, deviceType } = getDeviceClient();
    return { ...properties, os: operatingSystem, deviceType };
  } catch {
    return properties;
  }
};

// One path for both hosts. It sends the request .NET's Roblox.EventStream global sends (a
// credentialed keepalive fetch to ecsv2's www target, with the guest and session IDs), and the
// keepalive lets an outcome sent at pagehide land.
const sendEvent = (eventName: string, eventProperties: EventProperties): void => {
  try {
    if (window == null) {
      return;
    }
    const guestId = getGuestId();
    const sessionId = getSessionId();
    getTracker()
      .sendEventViaFetch({
        target: "www",
        localTime: new Date(),
        eventType: eventName,
        context: CONTEXT,
        ...(guestId === false ? {} : { guestId }),
        ...(sessionId === false ? {} : { sessionId }),
        additionalProperties: withDevice(withBrowserId(eventProperties)),
      })
      .catch(() => undefined);
  } catch {
    // Telemetry is best-effort and never reaches the caller.
  }
};

const predictionProperties = (prediction: InstallPrediction): EventProperties => ({
  state: prediction.state,
  ...(prediction.updatedAt == null
    ? {}
    : { ageSeconds: Math.max(0, Math.floor(Date.now() / 1000) - prediction.updatedAt) }),
});

const joinProperties = ({
  generation,
  joinAttemptId,
}: {
  generation?: number;
  joinAttemptId?: string;
}): EventProperties => ({
  ...(generation == null ? {} : { generation }),
  ...(joinAttemptId == null ? {} : { joinAttemptId }),
});

const createInstallStatusTelemetry = (
  trackCounter: TrackAppShellCounter<typeof observabilityRegistry>,
): InstallStatusTelemetry & { onWritten: (write: InstallPredictionWrite) => void } => ({
  onClick: (click: InstallClickEvent) => {
    sendEvent("installPredictionAtClick", {
      ...predictionProperties(click.prediction),
      routed: click.routed,
      surface: click.surface,
      launchType: click.launchType,
      ...joinProperties(click),
    });
    // The click mix counts Play and Join only; a deep link is never labeled.
    if (click.launchType === "startGame") {
      trackCounter("InstallPrediction", { state: click.prediction.state });
    }
  },
  onOutcome: (launch: LaunchOutcomeEvent) => {
    sendEvent("appLaunchOutcome", {
      outcome: launch.outcome,
      ...(launch.noLabelReason == null ? {} : { reason: launch.noLabelReason }),
      ...(launch.firstStatus == null ? {} : { firstStatus: launch.firstStatus }),
      ...(launch.msToStatus == null ? {} : { msToStatus: launch.msToStatus }),
      ...(launch.predictionAtClick == null ? {} : { predictionAtClick: launch.predictionAtClick }),
      focusSignal: launch.focusSignal,
      ...(launch.firstBlurMs == null ? {} : { firstBlurMs: launch.firstBlurMs }),
      ...(launch.focusBackMs == null ? {} : { focusBackMs: launch.focusBackMs }),
      ...(launch.secondBlurMs == null ? {} : { secondBlurMs: launch.secondBlurMs }),
      ...joinProperties(launch),
    });
    trackCounter("InstallObservation", {
      outcome: launch.outcome,
      reason: launch.noLabelReason ?? "none",
    });
  },
  onAppRunningCheck: (check: AppRunningCheckEvent) => {
    sendEvent("appRunningCheck", { ...check });
    trackCounter("AppRunningCheck", { result: check.result });
  },
  onFallbackDialogAction: (event: FallbackDialogActionEvent) => {
    sendEvent("fallbackDialogAction", { action: event.action, ...joinProperties(event) });
  },
  onWritten: (write: InstallPredictionWrite) => {
    // The counter sees every write; the event only a change of state.
    trackCounter("InstallWrite", { to: write.to });
    if (write.from === write.to) {
      return;
    }
    sendEvent("installPredictionChanged", {
      from: write.from,
      to: write.to,
      cause: write.cause,
      persisted: write.persisted,
      ...joinProperties(write),
    });
  },
});

let unregister: (() => void) | null = null;

/**
 * Reports the observer's and launcher's install-status telemetry as EventStream events and
 * AppShell counters for `host`. Call once where the page creates its game launcher; a second call
 * replaces the first. Returns a function that stops reporting.
 */
export const registerInstallStatusTelemetry = (host: AppShellHost): (() => void) => {
  unregister?.();
  const telemetry = createInstallStatusTelemetry(
    createAppShellTracker(
      observabilityRegistry,
      createFireTelemetryCounter(observabilityRegistry.featureName),
      host,
    ),
  );
  setInstallStatusTelemetry(telemetry);
  const stopListening = onInstallPredictionWritten(telemetry.onWritten);
  // A replaced registration's stop must not clear the one that replaced it.
  const stop = () => {
    if (unregister !== stop) {
      return;
    }
    unregister = null;
    stopListening();
    setInstallStatusTelemetry(null);
  };
  unregister = stop;
  return stop;
};
