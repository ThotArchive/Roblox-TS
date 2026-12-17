import type { ErrorEvent, Exception } from "@sentry/browser";

/**
 * Bounded set of `category` label values. Client telemetry keeps only the top 10 values of a
 * label (the rest become `__ALL_OTHERS__`, which takes one of the 10 slots), so there are 9.
 * Anything not listed, including rarer kinds (RangeError, thrown non-Error values, messages),
 * maps to `Other`.
 */
export type ErrorCategory =
  | "ReferenceError"
  | "TypeError"
  | "SyntaxError"
  | "ChunkLoadError"
  | "Network"
  | "Aborted"
  | "DOMException"
  | "Error"
  | "Other";

const JS_ERROR_TYPES = new Set(["ReferenceError", "TypeError", "SyntaxError"]);

const DOM_EXCEPTION_TYPES = new Set([
  "DOMException",
  "NotAllowedError",
  "SecurityError",
  "QuotaExceededError",
  "NotFoundError",
  "NotReadableError",
  "NotSupportedError",
  "InvalidStateError",
  "OverconstrainedError",
]);

/**
 * Network: a request got no successful response (no response, timed out, or an error status).
 * Timeouts count here rather than as Aborted: a backend that doesn't answer is what an outage
 * looks like. Aborted is for requests cancelled on purpose (navigation, unmount, user cancel).
 *
 * Matched by message as well as type, because the error classes don't carry a useful type:
 * @rbx/core-lib/http's HttpError, UnknownFetchError and AbortError don't set `name`, so Sentry
 * reports them as plain `Error`. Known limitation: @rbx/core-scripts/http (axios 0.18) errors
 * aren't recognised and fall into Error/Other.
 */
const NETWORK_TYPES = new Set(["FetchError", "ResponseError", "NetworkError", "TimeoutError"]);
const ABORTED_TYPES = new Set(["AbortError"]);

const NETWORK_MESSAGES = [
  // fetch failures (Chrome, Safari, Firefox), also UnknownFetchError, which keeps the message.
  /^(?:Failed to fetch|Load failed|NetworkError when attempting to fetch)/i,
  // core-lib HttpError: "<status> <METHOD> <url>".
  /^\d{3} [A-Z]+ https?:\/\//,
  // AbortSignal.timeout() (Chrome; Safari and Firefox), also core-lib AbortError code Timeout.
  /^(?:signal timed out|The operation timed out)/i,
];
// AbortController.abort() messages (Chrome, Safari, Firefox), also core-lib AbortError code Abort.
const ABORTED_MESSAGE =
  /^(?:signal is aborted without reason|The operation was aborted|The user aborted a request|This operation was aborted|Fetch is aborted)/i;
// Bundler chunk failures, plus native dynamic import failures (Chrome/Firefox, Safari). Checked
// before Network, because Chrome's message also starts with "Failed to fetch".
const CHUNK_LOAD_MESSAGE =
  /Loading (?:CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i;
const NON_ERROR_MESSAGE = /^(?:Non-Error|Object captured as)/i;
const isNetworkError = (type: string, message: string) =>
  NETWORK_TYPES.has(type) || NETWORK_MESSAGES.some(pattern => pattern.test(message));

/**
 * Categories that are code bugs. When the event has stack frames, these only count if one comes
 * from a host we own, so errors thrown by injected scripts and third-party SDKs are left out.
 * Events with no frames at all (unhandled non-Error rejections, captureMessage, captured
 * strings) can't be attributed either way, so they count.
 */
const FIRST_PARTY_FRAME_REQUIRED = new Set<ErrorCategory>([
  "ReferenceError",
  "TypeError",
  "SyntaxError",
  "Error",
  "Other",
]);

/**
 * Sentry lists the cause chain first; the error that was actually thrown is last.
 * (No `Array.prototype.at`: this bundle runs on every .NET page, including old Safari.)
 */
const getThrownException = (event: ErrorEvent): Exception | undefined => {
  const values = event.exception?.values;
  // eslint-disable-next-line e18e/prefer-array-at -- Array.prototype.at is missing before Safari 15.4
  return values && values.length > 0 ? values[values.length - 1] : undefined;
};

export const categorizeError = (event: ErrorEvent): ErrorCategory => {
  const exception = getThrownException(event);
  if (!exception) return "Other"; // captureMessage, no exception

  const type = exception.type ?? "";
  const message = exception.value ?? "";

  // Thrown non-Error values (strings, objects, empty rejections).
  if (exception.mechanism?.synthetic || type === "UnhandledRejection") return "Other";
  if (NON_ERROR_MESSAGE.test(message)) return "Other";
  if (type === "ChunkLoadError" || CHUNK_LOAD_MESSAGE.test(message)) return "ChunkLoadError";
  if (isNetworkError(type, message)) return "Network";
  if (ABORTED_TYPES.has(type) || ABORTED_MESSAGE.test(message)) return "Aborted";
  if (DOM_EXCEPTION_TYPES.has(type)) return "DOMException";
  if (JS_ERROR_TYPES.has(type)) return type as ErrorCategory; // eslint-disable-line @typescript-eslint/no-unsafe-type-assertion
  if (type === "Error") return "Error";
  return "Other";
};

const URL_HOST = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i;

/** Whether any exception in the event has stack frames. */
export const hasStackFrames = (event: ErrorEvent): boolean =>
  event.exception?.values?.some(exception => (exception.stacktrace?.frames?.length ?? 0) > 0) ??
  false;

/** Whether any stack frame of any exception in the event comes from a host we own. */
export const hasFirstPartyFrame = (
  event: ErrorEvent,
  isFirstPartyHost: (host: string) => boolean,
): boolean =>
  event.exception?.values?.some(exception =>
    exception.stacktrace?.frames?.some(frame => {
      const host = URL_HOST.exec(frame.filename ?? "")?.[1];
      return host != null && isFirstPartyHost(host);
    }),
  ) ?? false;

export type SentryErrorCounterLimits = {
  /** How many times the same category + message is counted per page load. */
  perError: number;
  /** How many errors in total are counted per page load. */
  perPage: number;
};

export const DEFAULT_LIMITS: SentryErrorCounterLimits = { perError: 5, perPage: 25 };

/**
 * The page's segment in metric names: the internal page name with characters outside
 * [A-Za-z0-9_] replaced by `_`. Same rule as the PagePerf histograms and
 * observability-framework's `pagePerfPageSegment`, so dashboards can build the names.
 * A missing name is "Unknown", matching `UNKNOWN_PAGE_NAME` in
 * `@rbx/www-common/src/pagePerformance.ts` (not exported, hence the literal).
 */
export const pageMetricSegment = (internalPageName: string | undefined): string =>
  (internalPageName === undefined || internalPageName === ""
    ? "Unknown"
    : internalPageName
  ).replace(/[^A-Za-z0-9_]/g, "_");

type Publish = (name: string, attributes: Record<string, string>) => void;

export type SentryErrorCounterOptions = {
  publish: Publish;
  getInternalPageName: () => string | undefined;
  isFirstPartyHost: (host: string) => boolean;
  limits?: SentryErrorCounterLimits;
};

// Messages can embed ids or URLs; cap the length so the per-page map stays small.
const MAX_KEY_MESSAGE_LENGTH = 200;

/**
 * Counts Sentry error events with web-telemetry, independent of Sentry's own sampling.
 *
 * - `SentryError_<Page>{category, handled}` for each counted error.
 * - `SentryErrorCapReached_<Page>{category, cap}` once when a page-load limit is hit, so a loop
 *   that is capped is still visible.
 *
 * The page is in the metric name, not a label, because client telemetry keeps only the top 10
 * values of a label; as a label, most pages would fall into `__ALL_OTHERS__`.
 *
 * Counting stops once the page is hidden for navigation (`stop`), because navigating away aborts
 * requests and produces errors that mean nothing. A page restored from the back/forward cache
 * counts again (`resume`), with fresh per-page-load limits.
 */
export const createSentryErrorCounter = ({
  publish,
  getInternalPageName,
  isFirstPartyHost,
  limits = DEFAULT_LIMITS,
}: SentryErrorCounterOptions) => {
  let countsByKey = new Map<string, number>();
  let total = 0;
  let perPageCapReported = false;
  let unloading = false;

  const track = (event: ErrorEvent): void => {
    if (unloading) return;

    const category = categorizeError(event);
    if (
      FIRST_PARTY_FRAME_REQUIRED.has(category) &&
      hasStackFrames(event) &&
      !hasFirstPartyFrame(event, isFirstPartyHost)
    ) {
      return;
    }

    const page = pageMetricSegment(getInternalPageName());

    if (total >= limits.perPage) {
      if (!perPageCapReported) {
        perPageCapReported = true;
        publish(`SentryErrorCapReached_${page}`, { category, cap: "perPage" });
      }
      return;
    }

    const exception = getThrownException(event);
    const message = (exception?.value ?? event.message ?? "").slice(0, MAX_KEY_MESSAGE_LENGTH);
    const key = `${category}:${message}`;
    const count = countsByKey.get(key) ?? 0;
    if (count >= limits.perError) {
      if (count === limits.perError) {
        // Bump past the limit so the cap counter fires once per error, not on every repeat.
        countsByKey.set(key, count + 1);
        publish(`SentryErrorCapReached_${page}`, { category, cap: "perError" });
      }
      return;
    }

    countsByKey.set(key, count + 1);
    total += 1;
    publish(`SentryError_${page}`, {
      category,
      handled: String(exception?.mechanism?.handled ?? true),
    });
  };

  const stop = (): void => {
    unloading = true;
  };

  /** For a page restored from the back/forward cache: count again, as a new page load. */
  const resume = (): void => {
    unloading = false;
    countsByKey = new Map();
    total = 0;
    perPageCapReported = false;
  };

  return { track, stop, resume };
};
