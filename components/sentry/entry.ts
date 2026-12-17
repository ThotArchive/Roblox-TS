import {
  init as initSentry,
  browserTracingIntegration,
  setUser,
  setTag,
  startSpan,
  getActiveSpan,
  flush,
  captureException,
  dedupeIntegration,
  getClient,
} from "@sentry/browser";
import { authenticatedUser } from "@rbx/core-scripts/legacy/header-scripts";
import { getDeviceMeta } from "@rbx/core-scripts/meta/device";
import { requestCountryCode as getRequestCountryCode } from "@rbx/core-scripts/meta/requestContext";
import { isTestSite } from "@rbx/core-scripts/meta/environment";
import { sendToOtel } from "@rbx/www-common/sentry/sentryToOtel";
import { DeviceMeta } from "@rbx/www-common/device/types";
import { browserFromUserAgent } from "@rbx/www-common/device/utils";
import { parseCountryCode } from "@rbx/www-common/country";
import type { TracingResources } from "@rbx/www-common/sentry/tracingResources";
import { getOtelCollectorTracesEndpoint } from "@rbx/www-common/sentry/otelEndpoint";
import environmentUrls from "@rbx/environment-urls";
import { reportWebVitals } from "@rbx/www-common/webVitals";
import { buildTransport } from "@rbx/www-common/sentry/buildSentryTransport";
import {
  isFirstPartyHost,
  isNoiseEvent,
  NOISE_DENY_URLS,
  NOISE_IGNORE_ERRORS,
} from "@rbx/www-common/sentry/noiseFilters";
import { createFireTelemetryCounter } from "@rbx/web-telemetry/v2/fire";
import { flushQueuedSentryCalls, type SentryGlobal } from "@rbx/core-scripts/sentry";
import { buildSampleRate } from "./src/utils/buildSampleRate";
import {
  normalizeLocalePath,
  shouldSendTraceToSentry,
  buildTracesSampler,
} from "./src/utils/tracesSampler";
import { filterSentryTransaction } from "./src/utils/filterSentryTransaction";
import { getSelfHostedDsn } from "./src/utils/sentryEndpoint";
import { createSentryErrorCounter } from "./src/utils/sentryErrorCounter";
import { createErrorBeforeSend } from "./src/utils/errorBeforeSend";

import "@rbx/web-telemetry/page-telemetry";

declare global {
  interface Window {
    Sentry?: SentryGlobal;
  }
}

const metaTag = document.querySelector<HTMLMetaElement>('meta[name="sentry-meta"]');
const environmentMetaTag = document.querySelector<HTMLMetaElement>('meta[name="environment-meta"]');
const { dsn, envName, sampleRate, tracesSampleRate } = metaTag?.dataset ?? {};
const DEFAULT_DSN =
  "https://24df60727c94bd0aa14ab1269d104a21@o293668.ingest.us.sentry.io/4509158985826304";
const primaryDsn = dsn ?? DEFAULT_DSN;
const otelEndpoint = getOtelCollectorTracesEndpoint(
  window.location.hostname,
  environmentMetaTag?.dataset,
);
const selfHostedDsn = getSelfHostedDsn(window.location.hostname, environmentMetaTag?.dataset);

const parsedSampleRate = sampleRate == null ? 0.001 : parseFloat(sampleRate);
const parsedTracesSampleRate = tracesSampleRate == null ? 0 : parseFloat(tracesSampleRate);
const isTransactionOff = parsedTracesSampleRate === 0;
// 0.8% is the targeted trace sample rate for WWW telemetry
// Ramping up can be done by changing SentryTracesSampleRate on the admin site
// Sitetests are meant to be traced end to end, so they take the full rate and
// skip the noise cuts. beforeSendTransaction still holds Sentry Cloud near
// SENTRY_BASE, so this only widens what reaches our own collector.
const fullSample = !isTransactionOff && isTestSite();
const perfBase = fullSample ? 1 : Math.min(parsedTracesSampleRate, 0.008);
const SENTRY_BASE = 0.0005;

// Derived once and reused by beforeSendTransaction and the DOMContentLoaded handler.
const user = authenticatedUser as typeof authenticatedUser | undefined;
const getPageMetaTag = () => document.querySelector<HTMLMetaElement>('meta[name="page-meta"]');

// Errors are counted with web-telemetry for 100% of events, so Sentry's own error sampling is
// turned off (sampleRate: 1) and the same per-page rate is applied in beforeSend instead.
// Sentry's Dedupe moves into beforeSend too, after sampling (see errorBeforeSend.ts).
const errorCounter = createSentryErrorCounter({
  publish: createFireTelemetryCounter("WWW_PageTelemetry"),
  getInternalPageName: () => getPageMetaTag()?.dataset.internalPageName,
  isFirstPartyHost,
});
const dedupe = dedupeIntegration();
const errorBeforeSend = createErrorBeforeSend({
  isNoiseEvent,
  track: errorCounter.track,
  sampleRate: buildSampleRate(parsedSampleRate),
  dedupe: {
    processEvent: event => {
      const client = getClient();
      // Dedupe is synchronous and returns the event it was given, or null for a duplicate.
      const result = client ? dedupe.processEvent?.(event, {}, client) : event;
      return result === null ? null : event;
    },
  },
});
// Navigating away aborts requests and throws errors that mean nothing; stop counting then.
// pagehide also fires when the page enters the back/forward cache, so resume on restore.
window.addEventListener("pagehide", errorCounter.stop);
window.addEventListener("pageshow", event => {
  if (event.persisted) errorCounter.resume();
});

const deviceMeta = getDeviceMeta();
const deviceInfo: TracingResources["deviceInfo"] = {
  deviceType: DeviceMeta.shape.deviceType.parse(deviceMeta?.deviceType),
  browser: browserFromUserAgent(navigator.userAgent),
};
const tracingResources: TracingResources = {
  deviceInfo,
  requestCountryCode: parseCountryCode(getRequestCountryCode()),
};

initSentry({
  dsn: primaryDsn,
  // Dedupe runs in beforeSend after sampling instead (see errorBeforeSend.ts).
  integrations: defaultIntegrations => [
    ...defaultIntegrations.filter(integration => integration.name !== "Dedupe"),
    browserTracingIntegration({
      detectRedirects: true,
    }),
  ],
  environment: envName ?? "staging",
  /// Keep a base perf rate visible (docs/telemetry). If tracesSampler is present,
  tracesSampleRate: perfBase,
  // Spans are created at source; Sentry ingest is filtered in beforeSendTransaction.
  tracesSampler: isTransactionOff ? undefined : buildTracesSampler(perfBase, fullSample),
  sampleRate: 1,
  replaysOnErrorSampleRate: parsedSampleRate,
  denyUrls: NOISE_DENY_URLS,
  ignoreErrors: NOISE_IGNORE_ERRORS,
  beforeSend: errorBeforeSend,
  beforeSendTransaction: event => {
    // Full transaction to OTEL; filtered copy to Sentry for quota reduction.
    sendToOtel(otelEndpoint, event, tracingResources);
    // The trace was oversampled to the OTEL rate; deterministically downsample
    // to the Sentry target rate. Mirror the tracesSampler input (transaction
    // name first) so the decision uses the same rule that sampled this trace.
    const pathname = typeof window !== "undefined" ? window.location.pathname : "";
    const path = normalizeLocalePath(event.transaction ?? pathname);
    const traceId = event.contexts?.trace?.trace_id ?? "";
    const parentSampled =
      event.sdkProcessingMetadata?.capturedSpanScope?.getPropagationContext().sampled;
    if (!shouldSendTraceToSentry(traceId, path, perfBase, SENTRY_BASE, parentSampled)) return null;
    return filterSentryTransaction(event);
  },
  // Builds a dual write transport system to write to on-prem Sentry
  // Can be reverted when fully migrated off Sentry Cloud for errors
  transport: buildTransport(primaryDsn, selfHostedDsn),
});

const setPageNameTagFromMeta = (pageMetaTag = getPageMetaTag()) => {
  const internalPageName = pageMetaTag?.dataset.internalPageName;
  if (internalPageName) {
    setTag("internal-page-name", internalPageName);
  }
};

// Set the user and page tag before anything is captured (including the queued captures replayed
// below): scope data is applied when an event is captured, not when it's sent.
setUser({
  id: user?.id?.toString() ?? "-1",
  username: user?.name ?? "unknown",
});
setPageNameTagFromMeta();

// Expose Sentry as a global for non-module consumers. Only now that Sentry.init has run: until the
// global exists, @rbx/core-scripts/sentry queues captures, and those are sent first so nothing
// reaches an SDK that isn't set up yet.
if (typeof window !== "undefined") {
  const sentry: SentryGlobal = {
    startSpan,
    getActiveSpan,
    flush,
    captureException,
  };

  flushQueuedSentryCalls(captureException);
  window.Sentry = sentry;
}

// Send Core Web Vitals to the event stream (Superset) at 100% on page hide.
// Hosted here to reuse the sentry SCS that loads on every legacy (.NET) page; it
// does NOT use the Sentry API (a send-hook would be trace-sampled, never 100%).
// Next.js has its own implementation (packages/www-nextjs ReportWebVitals).
reportWebVitals(
  environmentUrls.apiGatewayUrl,
  () => user?.id,
  () => getPageMetaTag()?.dataset.internalPageName,
  "dotnet",
);

const initPageMetaTracking = () => {
  // Set the tag again: while the document was loading, the page-meta tag may not have been in the
  // DOM yet when the tag was first set above.
  const pageMetaTag = getPageMetaTag();
  setPageNameTagFromMeta(pageMetaTag);

  // Watch for changes to the page-meta tag and update the Sentry tag
  const observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      if (
        mutation.type === "attributes" &&
        mutation.attributeName === "data-internal-page-name" &&
        mutation.target instanceof HTMLMetaElement
      ) {
        const newValue = mutation.target.dataset.internalPageName;
        if (newValue) {
          setTag("internal-page-name", newValue);
        }
      }
    });
  });

  if (pageMetaTag) {
    observer.observe(pageMetaTag, {
      attributes: true,
      attributeFilter: ["data-internal-page-name"],
    });
  }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPageMetaTracking);
} else {
  initPageMetaTracking();
}
