import { abortableTimeout } from "@rbx/core-lib/async-result";
import { window } from "@rbx/core-lib/browser";
import {
  type ClientStatus,
  clientStatusAttempts,
  clientStatusRetryDelayMs,
  getClientStatus,
} from "../gameLaunch/api";
import type { InstallState, Outcome } from "./codec";
import {
  isFocusSignalSupported,
  type LaunchFocus,
  type LaunchFocusWatch,
  watchLaunchFocus,
} from "./focusSignal";
import { getInstallPrediction, recordHandlerPresent, recordOutcome } from "./prediction";
import { type FallbackDialogAction, installStatusTelemetry, type NoLabelReason } from "./telemetry";

/** What reset client-status or launched the client. Each starts a new generation. */
export type LaunchKind = "startGame" | "studio" | "deepLink";

/**
 * What the install dialog shows for its launch: loading until its last read, then started (the
 * client reported a status) or not started (offer the download).
 */
export type LaunchDialogStatus = "loading" | "started" | "notStarted";

export type LaunchDialogStatusListener = (status: LaunchDialogStatus) => void;

type Observation = {
  generation: number;
  joinAttemptId?: string;
  // The launch opened an install dialog that reads its status from here.
  hasDialog: boolean;
  // Set by the dialog's first watch. Only that dialog can watch again, while it has no listener:
  // between a strict-mode unmount and remount.
  watch?: { watcher: unknown; listener: LaunchDialogStatusListener | null };
  dialogStatus: LaunchDialogStatus;
  // Set once the launch can only get no label; the reads still serve an open dialog.
  noLabelReason?: NoLabelReason;
  // Aborted when the observation finishes, which cuts its waits short.
  finished: AbortSignal;
  stop: (reason: NoLabelReason) => void;
};

// What the observer reports when it finishes, before the launch's own fields.
type Label =
  | { outcome: "confirmed" | "miss" }
  | { outcome: "no-label"; noLabelReason: NoLabelReason };

// A launch ends other tabs' observations as `otherTab`; web play ends them as `webPlay`.
type LaunchMessage = { type: "launch" | "webPlay" };

const CHANNEL_NAME = "rbx-install-status";

let currentGeneration = 0;
let latest: Observation | null = null;
let channel: BroadcastChannel | null | undefined;

const isRunning = (observation: Observation | null): observation is Observation =>
  observation != null && !observation.finished.aborted;

// The dialog is loading and either hasn't watched yet or is watching now.
const dialogWantsReads = (observation: Observation): boolean =>
  observation.hasDialog &&
  observation.dialogStatus === "loading" &&
  (observation.watch == null || observation.watch.listener != null);

const wantsReads = (observation: Observation): boolean =>
  observation.noLabelReason == null || dialogWantsReads(observation);

const setDialogStatus = (observation: Observation, status: LaunchDialogStatus): void => {
  if (observation.dialogStatus === status) {
    return;
  }
  // eslint-disable-next-line no-param-reassign -- the observation is this module's own state
  observation.dialogStatus = status;
  try {
    observation.watch?.listener?.(status);
  } catch {
    // A dialog's failure must not stop the observation.
  }
};

// The launch gets no label, and reading stops once no open dialog needs the reads.
const withholdLabel = (observation: Observation, reason: NoLabelReason): void => {
  // eslint-disable-next-line no-param-reassign -- the observation is this module's own state
  observation.noLabelReason ??= reason;
  if (!wantsReads(observation)) {
    observation.stop(observation.noLabelReason);
  }
};

const isLaunchMessage = (data: unknown): data is LaunchMessage =>
  typeof data === "object" &&
  data != null &&
  "type" in data &&
  (data.type === "launch" || data.type === "webPlay");

const onChannelMessage = (event: MessageEvent<unknown>): void => {
  if (isLaunchMessage(event.data) && isRunning(latest)) {
    withholdLabel(latest, event.data.type === "webPlay" ? "webPlay" : "otherTab");
  }
};

// Opened on the first launch, so a tab that never launches never listens.
const getChannel = (): BroadcastChannel | null => {
  if (channel === undefined) {
    try {
      const Channel = window?.BroadcastChannel;
      channel = Channel == null ? null : new Channel(CHANNEL_NAME);
      channel?.addEventListener("message", onChannelMessage);
    } catch {
      channel = null;
    }
  }
  return channel;
};

const broadcast = (message: LaunchMessage): void => {
  try {
    getChannel()?.postMessage(message);
  } catch {
    // Other tabs keep observing; their outcome is still this browser's.
  }
};

/**
 * Call at every client-status reset and deep link, including Studio launches that aren't
 * observed. Ends this tab's running observation with no label, tells other tabs to end theirs,
 * and returns the generation to observe. Never throws.
 */
export const startLaunchGeneration = (kind: LaunchKind): number => {
  currentGeneration += 1;
  if (isRunning(latest)) {
    latest.stop(kind === "deepLink" ? "deepLink" : "superseded");
  }
  broadcast({ type: "launch" });
  return currentGeneration;
};

/**
 * Call when web play opens. Its client reports client-status under this browser too, so a
 * running observation, in this tab or another, can't count a status as the app's: the launch
 * gets no label. An open install dialog keeps its reads. Never throws.
 */
export const markWebPlayOpened = (): void => {
  if (isRunning(latest)) {
    withholdLabel(latest, "webPlay");
  }
  broadcast({ type: "webPlay" });
};

// When the loading dialog's last read is due, counted from the click: past it, a launch that
// hasn't been sent gets no label.
const LAST_READ_OFFSET_MS = (clientStatusAttempts - 1) * clientStatusRetryDelayMs;

export type ObserveLaunchOutcomeOptions = {
  /** From {@link startLaunchGeneration}. A newer generation ends this observation. */
  generation: number;
  joinAttemptId?: string;
  signal?: AbortSignal;
  /**
   * Resolves once this tab's client-status reset has resolved and the launch was sent. Reads wait
   * for it, so none reads the previous launch's status. A rejection, or no result by the dialog's
   * last read, means no label, as `error`.
   */
  launched?: Promise<unknown>;
  /** The launch opened an install dialog, which reads its status from this observation. */
  hasDialog?: boolean;
  /** What {@link reportLaunchClick} read for this launch, reported with its outcome. */
  predictionAtClick?: InstallState;
};

/**
 * Reads client-status after this tab's reset, exactly as the loading dialog does, and labels the
 * launch at the last read: *confirmed* when any read isn't `Unknown` (`BootstrapperInstalling`
 * counts), a *miss* when every read is `Unknown`, and *no label* otherwise (see
 * {@link NoLabelReason}).
 * Where the page's focus shows the app's handler ({@link isFocusSignalSupported}), it records
 * the page's focus from the launch to the label. There a launch every read missed is no label, as
 * `handlerPresent`, if the page lost focus, which writes `unknown` whatever the prediction was: a
 * handler was seen, but no launch was confirmed.
 * Records *confirmed* and *miss* with `recordOutcome`, which writes nothing while `WriteEnabled`
 * is off. Never throws or rejects.
 */
export const observeLaunchOutcome = ({
  generation,
  joinAttemptId,
  signal,
  launched = Promise.resolve(),
  hasDialog = false,
  predictionAtClick,
}: ObserveLaunchOutcomeOptions): Promise<Outcome> => {
  const observedAt = Date.now();
  const focusSupported = isFocusSignalSupported();

  return new Promise<Outcome>(resolve => {
    const finished = new AbortController();

    const observation: Observation = {
      generation,
      ...(joinAttemptId == null ? {} : { joinAttemptId }),
      hasDialog,
      dialogStatus: "loading",
      finished: finished.signal,
      stop: () => undefined,
    };
    // Async steps re-check this, since a stop can land while they wait.
    const isStopped = () => finished.signal.aborted;

    // Set once the launch has opened its link.
    let focusWatch: LaunchFocusWatch | null = null;
    // Stops recording; what the page's focus did is fixed from the first call. A launch that
    // ended before its link opened was never watched, so it isn't `none` (watched, kept focus).
    const stopFocus = (): LaunchFocus => {
      if (!focusSupported) {
        return { focusSignal: "unsupported" };
      }
      return focusWatch?.stop() ?? { focusSignal: "notWatched" };
    };

    // Also for a page kept for back/forward: its timers don't run while it's away.
    const onPageHide = () => {
      observation.stop("closed");
    };

    const onAbort = () => {
      observation.stop("aborted");
    };

    const finish = (
      label: Label,
      status?: { firstStatus: ClientStatus; msToStatus: number },
    ): void => {
      if (isStopped()) {
        return;
      }
      finished.abort();
      const focus = stopFocus();
      window?.removeEventListener("pagehide", onPageHide);
      signal?.removeEventListener("abort", onAbort);
      if (observation.dialogStatus === "loading") {
        setDialogStatus(observation, "notStarted");
      }
      const ctx = { generation, ...(joinAttemptId == null ? {} : { joinAttemptId }) };
      if (label.outcome !== "no-label") {
        recordOutcome(label.outcome, ctx);
      } else if (label.noLabelReason === "handlerPresent") {
        recordHandlerPresent(ctx);
      }
      installStatusTelemetry.onOutcome({
        ...label,
        ...status,
        ...focus,
        ...(predictionAtClick == null ? {} : { predictionAtClick }),
        generation,
        ...(joinAttemptId == null ? {} : { joinAttemptId }),
      });
      resolve(label.outcome);
    };
    observation.stop = reason => {
      finish({ outcome: "no-label", noLabelReason: reason });
    };

    // The label the reads reached, unless something already ruled the launch out.
    const labeled = (outcome: "confirmed" | "miss"): Label =>
      observation.noLabelReason == null
        ? { outcome }
        : { outcome: "no-label", noLabelReason: observation.noLabelReason };

    // Ends early when the observation finishes.
    const sleepFor = (ms: number) => abortableTimeout(ms, finished.signal).promise;

    const run = async () => {
      // The reset and auth-ticket requests have no timeout of their own. If they haven't
      // resolved by the dialog's last read, the dialog offers the download then, as it does today.
      const isLaunched = await Promise.race([
        launched.then(
          () => true,
          () => false,
        ),
        sleepFor(LAST_READ_OFFSET_MS).then(() => false),
      ]);
      if (isStopped()) {
        return;
      }
      if (!isLaunched) {
        finish({ outcome: "no-label", noLabelReason: "error" });
        return;
      }
      // The link has just opened: the page can't have lost focus to its prompt yet.
      if (focusSupported) {
        focusWatch = watchLaunchFocus();
      }
      // Like the dialog's own polling (react-query's retry), the first read goes out once the
      // launch is sent, and each one after waits clientStatusRetryDelayMs after the read before.
      for (let attempt = 0; attempt < clientStatusAttempts; attempt += 1) {
        if (attempt > 0) {
          // eslint-disable-next-line no-await-in-loop
          await sleepFor(clientStatusRetryDelayMs);
        }
        if (isStopped()) {
          return;
        }
        if (!wantsReads(observation)) {
          break;
        }
        // Finishing cancels a read in flight.
        // eslint-disable-next-line no-await-in-loop
        const read = await getClientStatus({ signal: finished.signal });
        if (isStopped()) {
          return;
        }
        if (read.isErr()) {
          withholdLabel(observation, "error");
          continue;
        }
        const status = read.value;
        if (status !== "Unknown") {
          setDialogStatus(observation, "started");
          finish(labeled("confirmed"), {
            firstStatus: status,
            msToStatus: Date.now() - observedAt,
          });
          return;
        }
      }
      // The dialog's last read was still Unknown. A page that lost focus by now lost it to the
      // "Open Roblox?" prompt, so the app's handler is there: the prompt was dismissed or ignored,
      // or the app didn't report, or is gone. It isn't a miss, and it isn't proof of the app.
      // A page that had no focus when the link opened has no loss to show: a miss, as today.
      const label = labeled("miss");
      finish(
        label.outcome === "miss" && stopFocus().firstBlurMs != null
          ? { outcome: "no-label", noLabelReason: "handlerPresent" }
          : label,
      );
    };

    if (generation !== currentGeneration) {
      finish({ outcome: "no-label", noLabelReason: "superseded" });
      return;
    }
    if (signal?.aborted === true) {
      finish({ outcome: "no-label", noLabelReason: "aborted" });
      return;
    }
    latest = observation;
    window?.addEventListener("pagehide", onPageHide);
    signal?.addEventListener("abort", onAbort);
    // eslint-disable-next-line @rbx/promises/prefer-query-mutation, no-void -- run never rejects; it resolves through finish
    void run();
  });
};

// A dialog watches the latest observation that opened one, once, while it runs. The same dialog
// (`watcher`) can watch again while still loading, for a remount (React strict mode). A dialog
// opened by anything else, such as a Studio launch, a deep link or .NET's own launch paths, polls
// on its own as before; so does one that mounts after its observation finished.
const isWatchable = (
  observation: Observation | null,
  watcher: unknown,
): observation is Observation =>
  isRunning(observation) &&
  observation.hasDialog &&
  (observation.watch == null ||
    (observation.watch.watcher === watcher &&
      observation.watch.listener == null &&
      observation.dialogStatus === "loading"));

/** True when {@link watchLaunchDialogStatus} would return a subscription for `watcher`. Never throws. */
export const canWatchLaunchDialogStatus = (watcher: unknown): boolean =>
  isWatchable(latest, watcher);

/**
 * For the install dialog: follows the status of the launch that opened it, so the dialog sends
 * no requests of its own. Calls `listener` with the current status, then with each change.
 * Returns `null` when no observed launch opened this dialog; it should poll on its own then.
 * `watcher` identifies the dialog, so only the one that watched first can watch again. Never
 * throws, even when `listener` does.
 */
export const watchLaunchDialogStatus = (
  listener: LaunchDialogStatusListener,
  watcher: unknown,
): (() => void) | null => {
  const observation = latest;
  if (!isWatchable(observation, watcher)) {
    return null;
  }
  const watch: NonNullable<Observation["watch"]> = { watcher, listener };
  observation.watch = watch;
  try {
    listener(observation.dialogStatus);
  } catch {
    // A dialog's failure must not stop the observation.
  }
  return () => {
    if (observation.watch === watch) {
      watch.listener = null;
    }
  };
};

/**
 * Logs the prediction at a Play or deep-link click and returns its state, for the launch's
 * outcome. Every click it logs launches the app; the magic Play button logs the clicks it sends
 * to Play on Web.
 */
export const reportLaunchClick = ({
  launchType,
  generation,
  joinAttemptId,
  surface,
}: {
  launchType: "startGame" | "deepLink";
  generation: number;
  joinAttemptId?: string;
  /** The join attempt's origin, such as `PlayButton`. */
  surface?: string;
}): InstallState => {
  const prediction = getInstallPrediction();
  installStatusTelemetry.onClick({
    prediction,
    routed: "native",
    surface: surface ?? "unknown",
    launchType,
    generation,
    ...(joinAttemptId == null ? {} : { joinAttemptId }),
  });
  return prediction.state;
};

/**
 * Logs how the magic Play button's fallback dialog was resolved. A dialog that followed its
 * launch's observation resolves after that launch's last read, so the latest observation is its
 * launch, and the event carries its generation and join attempt. Never throws.
 */
export const reportFallbackDialogAction = (action: FallbackDialogAction): void => {
  const launch = latest?.watch == null ? null : latest;
  installStatusTelemetry.onFallbackDialogAction({
    action,
    ...(launch == null ? {} : { generation: launch.generation }),
    ...(launch?.joinAttemptId == null ? {} : { joinAttemptId: launch.joinAttemptId }),
  });
};
