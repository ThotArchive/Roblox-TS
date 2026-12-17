import environmentUrls from "@rbx/environment-urls";
import * as cookie from "@rbx/core-lib/cookie";
import { decode, encode, type InstallState, type Outcome, type StoredPrediction } from "./codec";
import { getInstallStatusConfig, type InstallStatusConfig } from "./config";

export const COOKIE_NAME = "RBXAppInstallState";

declare module "@rbx/core-lib/cookie" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface CookieRegistry {
    // Install status belongs to the device, so it isn't keyed by user. It only picks a UI variant.
    [COOKIE_NAME]: {
      readonly domain: string;
      readonly path: "/";
      readonly sameSite: "lax";
      readonly maxAge: number;
    };
  }
}

export type InstallPrediction = {
  state: InstallState;
  /** Unix seconds of the last write. */
  updatedAt?: number;
};

export type InstallPredictionWrite = {
  from: InstallState;
  to: InstallState;
  /**
   * The launch outcome, the app-running check, or a launch that showed the app's handler, that
   * made the write.
   */
  cause: Exclude<Outcome, "no-label"> | "app-running" | "handler-present";
  joinAttemptId?: string;
  /** The launch observer's generation, when an observation made the write. */
  generation?: number;
  /** False when the browser didn't keep the cookie, e.g. cookies are blocked. */
  persisted: boolean;
};

export type InstallPredictionWriteListener = (write: InstallPredictionWrite) => void;

// A value written more than a day ahead of this clock can't be invalidated by
// MinTrustedUpdatedAt, so it reads as unknown.
const MAX_CLOCK_SKEW_SECONDS = 24 * 60 * 60;

const unknownPrediction = (): InstallPrediction => ({ state: "unknown" });

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const isTrusted = (
  stored: StoredPrediction,
  config: Readonly<InstallStatusConfig>,
  now: number,
): boolean =>
  stored.updatedAt >= config.minTrustedUpdatedAt &&
  stored.updatedAt <= now + MAX_CLOCK_SKEW_SECONDS;

/**
 * The stored prediction, synchronously. Never throws: a missing, malformed or unsupported value,
 * or one older than `MinTrustedUpdatedAt`, reads as `unknown`.
 */
export const getInstallPrediction = (): InstallPrediction => {
  try {
    const value = cookie.get(COOKIE_NAME)?.value;
    const stored = value == null ? null : decode(value);
    if (stored == null || !isTrusted(stored, getInstallStatusConfig(), nowSeconds())) {
      return unknownPrediction();
    }
    return { ...stored };
  } catch {
    // No document (server render) or a cookie getter that throws.
    return unknownPrediction();
  }
};

// `installed` doesn't expire: a wrong one is corrected by the next launch's miss, or by its
// `handlerPresent`, which writes `unknown`. Browsers cap Max-Age at 400 days, so that's the
// longest it can be kept.
const INSTALLED_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

const ttlSeconds = (state: InstallState, config: Readonly<InstallStatusConfig>): number =>
  state === "installed" ? INSTALLED_MAX_AGE_SECONDS : config.notInstalledTtlSeconds;

const writeCookie = (stored: StoredPrediction, config: Readonly<InstallStatusConfig>): boolean => {
  const value = encode(stored);
  try {
    cookie.set(COOKIE_NAME, value, {
      domain: `.${environmentUrls.domain}`,
      path: "/",
      sameSite: "lax",
      maxAge: ttlSeconds(stored.state, config),
    });
    return cookie.get(COOKIE_NAME)?.value === value;
  } catch {
    return false;
  }
};

const listeners = new Set<InstallPredictionWriteListener>();

/** Called after every write `recordOutcome` makes. Returns a function that removes the listener. */
export const onInstallPredictionWritten = (
  listener: InstallPredictionWriteListener,
): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const emit = (write: InstallPredictionWrite): void => {
  for (const listener of listeners) {
    try {
      listener(write);
    } catch {
      // A listener's failure must not reach the launcher that recorded the outcome.
    }
  }
};

const write = (
  state: InstallState,
  cause: InstallPredictionWrite["cause"],
  ctx?: { joinAttemptId?: string; generation?: number },
): void => {
  const config = getInstallStatusConfig();
  if (!config.writeEnabled) {
    return;
  }
  const previous = getInstallPrediction();
  const next: StoredPrediction = { state, updatedAt: nowSeconds() };
  const persisted = writeCookie(next, config);
  emit({
    from: previous.state,
    to: next.state,
    cause,
    ...(ctx?.joinAttemptId == null ? {} : { joinAttemptId: ctx.joinAttemptId }),
    ...(ctx?.generation == null ? {} : { generation: ctx.generation }),
    persisted,
  });
};

/**
 * Applies the write rules to an observed outcome, from any state: the last outcome wins.
 * *Confirmed* writes `installed` and a *miss* writes `not-installed`. Every write refreshes the
 * TTL. Writes nothing while `WriteEnabled` is off. Never throws.
 */
export const recordOutcome = (
  outcome: Exclude<Outcome, "no-label">,
  ctx?: { joinAttemptId?: string; generation?: number },
): void => {
  write(outcome === "confirmed" ? "installed" : "not-installed", outcome, ctx);
};

/**
 * Writes `installed` because the server saw the user's Roblox app running on this operating
 * system. Same rules as {@link recordOutcome}. Never throws.
 */
export const recordAppRunning = (): void => {
  write("installed", "app-running");
};

/**
 * For a launch nothing confirmed whose page showed the app's `roblox-player:` handler: writes
 * `unknown`, whatever the prediction was. A handler was seen, so `not-installed` is wrong, but no
 * launch was confirmed and a handler can outlive the app, so `installed` can be wrong too: this is
 * how a stale `installed` is cleared where the handler's prompt takes the page's focus. Same rules
 * as {@link recordOutcome}. Never throws.
 */
export const recordHandlerPresent = (ctx?: {
  joinAttemptId?: string;
  generation?: number;
}): void => {
  write("unknown", "handler-present", ctx);
};
