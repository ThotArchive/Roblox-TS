import { document, window } from "@rbx/core-lib/browser";
import { Browser, currentBrowser } from "../currentBrowser";
import { getDeviceClient } from "../device/getDeviceClient";

/**
 * What the page's focus did during a launch, in order: `none` (it was watched and kept focus),
 * then `blur` (it lost focus), `blurFocus` (it got focus back) and `blurFocusBlur` (it lost focus
 * again). `unsupported` where focus says nothing about the launch, `notWatched` where the launch
 * ended before it opened its link, and `unfocusedAtStart` where the page already had no focus
 * when the launch opened its link, so it had none to lose to the prompt.
 */
export type FocusSignal =
  | "unsupported"
  | "notWatched"
  | "unfocusedAtStart"
  | "none"
  | "blur"
  | "blurFocus"
  | "blurFocusBlur";

/** A launch's {@link FocusSignal}, with the milliseconds from the launch to each step it reached. */
export type LaunchFocus = {
  focusSignal: FocusSignal;
  firstBlurMs?: number;
  focusBackMs?: number;
  secondBlurMs?: number;
};

/**
 * Whether the page's focus tells if a `roblox-player:` handler took the launch: desktop Chrome,
 * Edge and Firefox on Windows or Mac, outside the Roblox app. There the page loses focus when the
 * browser shows "Open Roblox?" or hands off to the app. Nothing happens without a handler.
 * With "Always open" in Edge on Windows only the app's window taking the foreground blurs the page.
 * Safari loses focus either way.
 * Never throws.
 */
export const isFocusSignalSupported = (): boolean => {
  try {
    const { isDesktop, isInApp, operatingSystem } = getDeviceClient();
    const browser = currentBrowser();
    return (
      isDesktop &&
      !isInApp &&
      (operatingSystem === "windows" || operatingSystem === "osx") &&
      (browser === Browser.Chrome || browser === Browser.Edge || browser === Browser.Firefox)
    );
  } catch {
    return false;
  }
};

export type LaunchFocusWatch = {
  /** Stops recording and returns what was recorded. Later calls return the same. */
  stop: () => LaunchFocus;
};

const steps = ["none", "blur", "blurFocus", "blurFocusBlur"] as const;

// A page that can't say whether it has focus counts as having it, and is watched as before.
const isUnfocused = (): boolean => {
  try {
    return document?.visibilityState === "hidden" || document?.hasFocus() === false;
  } catch {
    return false;
  }
};

/**
 * Records the page's focus from now, the moment the launch opened its link: a loss is a window
 * `blur` or the page going hidden, a return is a window `focus` or the page showing again. Only
 * the first loss, the return after it and the loss after that count. A page that has no focus now,
 * hidden or not focused, is `unfocusedAtStart` and isn't watched: the prompt can't take a focus
 * it doesn't have. Never throws.
 */
export const watchLaunchFocus = (): LaunchFocusWatch => {
  if (isUnfocused()) {
    const unfocused: LaunchFocus = { focusSignal: "unfocusedAtStart" };
    return { stop: () => unfocused };
  }
  const startedAt = Date.now();
  // Milliseconds from the launch to the first loss, the return and the second loss.
  const times: number[] = [];

  // Focus moving into a frame on the page also blurs the window, but the launch's frame is hidden
  // and never takes focus.
  const onLoss = (): void => {
    if (times.length === 0 || times.length === 2) {
      times.push(Date.now() - startedAt);
    }
  };
  const onReturn = (): void => {
    if (times.length === 1) {
      times.push(Date.now() - startedAt);
    }
  };
  const onVisibilityChange = (): void => {
    if (document?.visibilityState === "hidden") {
      onLoss();
    } else {
      onReturn();
    }
  };

  let result: LaunchFocus | null = null;
  try {
    window?.addEventListener("blur", onLoss);
    window?.addEventListener("focus", onReturn);
    document?.addEventListener("visibilitychange", onVisibilityChange);
  } catch {
    // No signal: the launch is labeled as it would be without one.
  }

  return {
    stop: () => {
      if (result == null) {
        try {
          window?.removeEventListener("blur", onLoss);
          window?.removeEventListener("focus", onReturn);
          document?.removeEventListener("visibilitychange", onVisibilityChange);
        } catch {
          // Nothing more is recorded once the result is read.
        }
        const [firstBlurMs, focusBackMs, secondBlurMs] = times;
        result = {
          focusSignal: steps[times.length] ?? "blurFocusBlur",
          ...(firstBlurMs == null ? {} : { firstBlurMs }),
          ...(focusBackMs == null ? {} : { focusBackMs }),
          ...(secondBlurMs == null ? {} : { secondBlurMs }),
        };
      }
      return result;
    },
  };
};
