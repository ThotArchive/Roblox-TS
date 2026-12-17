import $ from "jquery";
import "@rbx/core-scripts";
import { hbaMeta } from "@rbx/core-scripts/auth/hba";
import { buildConfigBoundAuthToken } from "@rbx/core-scripts/auth/bound-auth";

const { CurrentUser } = window.Roblox;

// Sampling constant.
const ONE_MILLION = 1_000_000;

// Expected key in whitelist for jQuery rollout.
const JQUERY_PSEUDO_API_SITE_KEY = "jQuery";

type BatWhitelistApiSampling = {
  apiSite: string;
  sampleRate: string;
};

type BatWhitelistWrapper = {
  Whitelist: BatWhitelistApiSampling[];
};

const ORIGINAL_XHR = Symbol("originalXhr");

type XhrFactory = (() => XMLHttpRequest) & { [ORIGINAL_XHR]?: () => XMLHttpRequest };

// Code that abuses the existing HBA meta tag to derive a per-million rollout of the jQuery
// interceptor (based on user ID).
let jQueryRolloutPerMillion = 0;
try {
  const hba = hbaMeta();
  if (hba.boundAuthTokenWhitelist) {
    // TODO: old, migrated code
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const batWhitelistWrapper = JSON.parse(hba.boundAuthTokenWhitelist) as BatWhitelistWrapper;
    const batWhitelist = batWhitelistWrapper.Whitelist;
    for (const apiSampling of batWhitelist) {
      if (apiSampling.apiSite === JQUERY_PSEUDO_API_SITE_KEY) {
        // Avoid negative numbers and NaN.
        jQueryRolloutPerMillion = Math.max(0, parseInt(apiSampling.sampleRate, 10) || 0);
        break;
      }
    }
  }
} catch (e) {
  // Not expected to happen.
  console.error("jQuery rollout calculation error:", e);
}

// Pre-compute the current user ID hashed per million.
let currentUserIdHashedPerMillion: number | null = null;
try {
  if (CurrentUser) {
    const userId = parseInt(CurrentUser.userId, 10);
    // Ignore spurious user IDs.
    if (Number.isNaN(userId) || userId <= 0) {
      currentUserIdHashedPerMillion = null;
    } else {
      currentUserIdHashedPerMillion = userId % ONE_MILLION;
    }
  }
} catch (e) {
  // Not expected to happen.
  console.error("CurrentUser hash calculation error:", e);
}

const shouldInitializeJQueryInterceptor = (): boolean => {
  if (jQueryRolloutPerMillion === ONE_MILLION) {
    return true;
  }
  if (currentUserIdHashedPerMillion === null) {
    return false;
  }
  return currentUserIdHashedPerMillion < jQueryRolloutPerMillion;
};

// After much trawling of jQuery documentation, there is no simple way to have an asynchronous
// operation always run before all jQuery requests globally. This is our best-effort as of 2024.
export const initializeBoundAuthTokensForJQuery = (): void => {
  if (!shouldInitializeJQueryInterceptor()) {
    return;
  }

  $.ajaxPrefilter((options: JQueryAjaxSettings) => {
    // 1. Override the current jQuery XMLHttpRequest constructor with an XMLHttpRequest constructor
    // that waits to inject BAT headers on `send`.
    // TODO: old, migrated code
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const currentXhr = (options.xhr ?? $.ajaxSettings.xhr) as XhrFactory;
    // A retry such as `$.ajax(options)` from the challenge interceptor passes settings that already
    // hold this wrapper, so wrap the original factory to keep a single BAT header.
    const originalXhr = currentXhr[ORIGINAL_XHR] ?? currentXhr;
    const batXhr: XhrFactory = () => {
      // 2. Instantiate the current XMLHttpRequest-like object (the default behavior of this
      // function option).
      const xhr = originalXhr();

      // Waiting on BAT generation would hang a synchronous request, so send those without BAT.
      if (options.async === false) {
        return xhr;
      }

      // 3. Kick off the Promise to generate BAT headers if necessary.
      // jQuery calls `xhr` after all prefilters have run, so `options` now matches the wire request:
      // `type` is the final method, `url` is final (with any GET `data` and `_` appended), and
      // `data` is the serialized body (removed for GET and HEAD). The URL is signed as an absolute
      // URL without its query or fragment, which is the form the server checks.
      let requestUrl: URL;
      try {
        // TODO: old, migrated code
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        requestUrl = new URL(options.url!, window.location.href);
      } catch {
        return xhr;
      }
      const configPromise = buildConfigBoundAuthToken({
        url: `${requestUrl.origin}${requestUrl.pathname}`,
        // TODO: old, migrated code
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        withCredentials: (options.xhrFields?.withCredentials as boolean) || false,
        // TODO: Differentiate between added and passed headers in the Promise's return value if
        // BAT generation ever needs to make use of passed headers.
        headers: {},
        method: options.type ?? "GET",
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        data: options.data,
      });

      // 4. Save the original unbound `send` method from the XMLHttpRequest-like instance.
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const originalSend = xhr.send;

      // 5. Replace the `send` method with one that waits for the BAT headers to be generated, then
      // uses `originalSend` to issue the desired request.
      xhr.send = (...args) => {
        // TODO: old, migrated code
        // eslint-disable-next-line no-void
        void configPromise
          .then(config => {
            try {
              Object.entries(config.headers ?? {}).forEach(([key, value]) => {
                // @ts-expect-error TODO: old, migrated code
                xhr.setRequestHeader(key, value.toString());
              });
            } catch (e) {
              // Not expected (only should happen if `send` was called previously).
              console.error("Could not set BAT headers:", e);
            }
          })
          .finally(() => {
            originalSend.apply(xhr, args);
          });
      };

      // 6. Return the overridden instance.
      return xhr;
    };
    batXhr[ORIGINAL_XHR] = originalXhr;
    // eslint-disable-next-line no-param-reassign
    options.xhr = batXhr;
  });
};
