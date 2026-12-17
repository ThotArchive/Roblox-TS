import type {
  startSpan,
  getActiveSpan,
  flush,
  captureException as sentryCaptureException,
} from "@sentry/browser";
import { window as browserWindow } from "@rbx/core-lib/browser";

/**
 * The Sentry surface `components/sentry` installs on the window.
 *
 * Signatures come from `@sentry/browser` rather than being written out, so this cannot drift from
 * what that component assigns.
 */
export type SentryGlobal = {
  startSpan: typeof startSpan;
  getActiveSpan: typeof getActiveSpan;
  flush: typeof flush;
  captureException: typeof sentryCaptureException;
};

/**
 * Reading a global another pack installs is this module's job, so the cast lives here and callers
 * import a typed accessor instead of touching `window`.
 */
const getSentry = (): SentryGlobal | undefined =>
  typeof window === "undefined" ? undefined : (window as { Sentry?: SentryGlobal }).Sentry;

/** Whether the Sentry pack has run and installed its global yet. */
export const isSentryReady = (): boolean => getSentry() !== undefined;

type CaptureArgs = Parameters<SentryGlobal["captureException"]>;
type QueuedCall = { args: CaptureArgs; queuedAtMs: number };

/**
 * Most calls queued before Sentry is ready. Matches the error counter's per-page-load limit in
 * `components/sentry`, so the queue never holds more than would be counted.
 */
export const MAX_QUEUED_SENTRY_CALLS = 25;

declare global {
  interface Window {
    /**
     * Calls made before `components/sentry` installs its global. On `window` because every
     * component bundles its own copy of this module, and the Sentry pack has to drain all of them.
     */
    __rbxSentryQueue?: QueuedCall[];
  }
}

const getQueue = (): QueuedCall[] | undefined => {
  if (browserWindow === undefined) return undefined;
  browserWindow.__rbxSentryQueue ??= [];
  return browserWindow.__rbxSentryQueue;
};

const enqueue = (args: CaptureArgs): void => {
  const queue = getQueue();
  if (queue && queue.length < MAX_QUEUED_SENTRY_CALLS) {
    queue.push({ args, queuedAtMs: Date.now() });
  }
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/**
 * Keys that make Sentry read the second `captureException` argument as a capture context rather
 * than an EventHint (`parseEventHintOrCaptureContext` in @sentry/core).
 */
const CAPTURE_CONTEXT_KEYS = [
  "user",
  "level",
  "extra",
  "contexts",
  "tags",
  "fingerprint",
  "propagationContext",
];

const isCaptureContext = (value: Record<string, unknown>): boolean =>
  Object.keys(value).some(key => CAPTURE_CONTEXT_KEYS.includes(key));

const withQueuedAtExtra = (
  context: Record<string, unknown>,
  queuedAtMs: number,
): Record<string, unknown> => ({
  ...context,
  extra: { ...(isPlainObject(context.extra) ? context.extra : {}), sentryQueuedAtMs: queuedAtMs },
});

/**
 * Adds when the call was queued, so the delay is visible in Sentry, without changing how Sentry
 * reads the second argument:
 * - a capture context gets it in `extra`;
 * - an EventHint (e.g. `{ mechanism, event_id }`) gets it in its own `captureContext`, because
 *   adding `extra` to the hint itself would make Sentry treat it as a capture context and drop
 *   the hint's fields;
 * - a Scope or a function, or a hint whose `captureContext` is one, is left alone.
 */
const annotateSecondArg = (context: unknown, queuedAtMs: number): unknown => {
  if (context === undefined) return { extra: { sentryQueuedAtMs: queuedAtMs } };
  if (!isPlainObject(context)) return context;
  if (isCaptureContext(context)) return withQueuedAtExtra(context, queuedAtMs);
  const { captureContext } = context;
  if (captureContext === undefined) {
    return { ...context, captureContext: { extra: { sentryQueuedAtMs: queuedAtMs } } };
  }
  if (!isPlainObject(captureContext)) return context;
  return { ...context, captureContext: withQueuedAtExtra(captureContext, queuedAtMs) };
};

const withQueuedAt = ([error, context]: CaptureArgs, queuedAtMs: number): CaptureArgs => [
  error,
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- same shape Sentry accepted when queued; only extra/captureContext.extra is added.
  annotateSecondArg(context, queuedAtMs) as CaptureArgs[1],
];

/**
 * Sends the calls queued before Sentry was ready, oldest first, and empties the queue.
 *
 * Called once by `components/sentry` right after `Sentry.init`, before it installs the global,
 * so nothing reaches an SDK that isn't set up yet.
 */
export const flushQueuedSentryCalls = (capture: SentryGlobal["captureException"]): void => {
  const queued = getQueue()?.splice(0) ?? [];
  for (const { args, queuedAtMs } of queued) {
    capture(...withQueuedAt(args, queuedAtMs));
  }
};

/**
 * Reports an exception with a full capture context (tags, extra, fingerprint).
 *
 * Until the Sentry pack installs its global, calls are queued (up to
 * {@link MAX_QUEUED_SENTRY_CALLS}) and sent when it does, so errors from a page's first render
 * aren't lost. Calls past the limit, or made by a page that unloads first, are dropped.
 */
export const captureException = (...args: CaptureArgs): void => {
  const sentry = getSentry();
  if (sentry) {
    sentry.captureException(...args);
    return;
  }
  enqueue(args);
};

/**
 * Logs an error and reports it to Sentry.
 *
 * `components/sentry` loads as its own pack, so the global may be absent when an early error fires.
 * The call is then queued and sent once Sentry is ready (see {@link captureException}).
 */
export const reportError = (error: unknown, context?: Record<string, unknown>): void => {
  console.error(error, context);

  captureException(error, context ? { extra: context } : undefined);
};
