import { addExternal, addLegacyExternal } from "@rbx/externals";
import * as coreLib from "@rbx/core-lib";
import * as coreUrl from "@rbx/core-lib/url";
import * as coreHttp from "@rbx/core-lib/http";
import * as endpoints from "@rbx/core-scripts/endpoints";
import * as fmtNumber from "@rbx/core-scripts/format/number";
import * as fmtString from "@rbx/core-scripts/format/string";
import * as http from "@rbx/core-scripts/http";
import * as httpUtil from "@rbx/core-scripts/http/util";
import * as accessibility from "@rbx/core-scripts/util/accessibility";
import * as batchRequest from "@rbx/core-scripts/util/batch-request";
import * as currentBrowser from "@rbx/core-scripts/util/current-browser";
import * as cursorPagination from "@rbx/core-scripts/util/cursor-pagination";
import * as date from "@rbx/core-scripts/util/date";
import * as pageName from "@rbx/core-scripts/util/page-name";
import * as ready from "@rbx/core-scripts/util/ready";
import * as url from "@rbx/core-scripts/util/url";
import * as boundAuth from "@rbx/core-scripts/auth/bound-auth";
import * as crypto from "@rbx/core-scripts/auth/crypto";
import * as fido2 from "@rbx/core-scripts/auth/fido2";
import * as hba from "@rbx/core-scripts/auth/hba";
import * as hybridResponse from "@rbx/core-scripts/auth/hybrid-response";
import * as dataStore from "@rbx/core-scripts/data-store";
import * as deepLink from "@rbx/core-scripts/deep-link";
import * as entityUrl from "@rbx/core-scripts/entity-url";
import * as eventStream from "@rbx/core-scripts/event-stream";
import * as game from "@rbx/core-scripts/game";
import * as guac from "@rbx/core-scripts/guac";
import * as hybrid from "@rbx/core-scripts/hybrid";
import * as localStorageService from "@rbx/core-scripts/local-storage";
import * as localStorageKeys from "@rbx/core-scripts/local-storage/keys";
import * as paymentsFlow from "@rbx/core-scripts/payments-flow";
import * as theme from "@rbx/core-scripts/theme";
import * as chat from "@rbx/core-scripts/util/chat";
import * as defer from "@rbx/core-scripts/util/defer";
import * as elementVisibility from "@rbx/core-scripts/util/element-visibility";
import * as upsell from "@rbx/core-scripts/util/upsell";
import * as user from "@rbx/core-scripts/util/user";
import * as CoreUtilities from "@rbx/core-scripts/legacy/core-utilities";
import * as CoreRobloxUtilities from "@rbx/core-scripts/legacy/core-roblox-utilities";
import * as webTelemetry from "@rbx/web-telemetry/fire";
import { runDeviceProbeInBackground } from "@rbx/device-probe/client";

import Intl from "@rbx/core-scripts/intl";
import { authenticatedUser } from "@rbx/core-scripts/meta/user";
import { hbaUnauthorizedEventName } from "@rbx/www-common/auth";
import { setClientInterceptors } from "@rbx/www-common/http";
import { defaultLocale, locales } from "@rbx/www-common/locale";
import { userIdFromNumber } from "@rbx/www-common/user";

import { initializeTheme } from "@rbx/core-scripts/theme/internal";
import { initializeBoundAuthTokensForJQuery } from "./src/boundAuthTokenHeaderInjector";
import { initializeGamepadNavigation } from "./src/directional-navigation";
import { getLegacyChallenge } from "./src/legacyChallenge";
import heartbeatInit from "./src/pageHeartbeat";
import { initReportingObserver } from "./src/reportingObserver";

addExternal(["Roblox", "core-lib", "index"], coreLib);
addExternal(["Roblox", "core-lib", "url", "index"], coreUrl);
addExternal(["Roblox", "core-lib", "http", "index"], coreHttp);

// The page's CSRF token, read up front as the Axios client did, so the first POST doesn't get a 403.
const getInitialCsrfToken = () => {
  const token = document.querySelector<HTMLMetaElement>("meta[name='csrf-token']")?.dataset.token;
  return token == null || token === "" ? null : token;
};

try {
  setClientInterceptors({
    getUserId: () => {
      const id = authenticatedUser()?.id;
      return id == null ? null : userIdFromNumber(id);
    },
    getLocale: () => {
      const locale = new Intl().getLocale();
      return coreLib.arrayIncludes(locales, locale) ? locale : defaultLocale;
    },
    challengeContainerId: "generic-challenge-container",
    onHbaUnauthorized: () =>
      !document.dispatchEvent(new Event(hbaUnauthorizedEventName, { cancelable: true })),
    getLegacyChallenge,
    getInitialCsrfToken,
  });
} catch {
  // do nothing for now
}

try {
  initializeBoundAuthTokensForJQuery();
  $.ajaxPrefilter(endpoints.ajaxPrefilter);
} catch {
  // do nothing for now
}

try {
  const addLocalePrefixToAnchorTag = (a: HTMLAnchorElement): void => {
    // Only match same site links
    if (a.hostname === window.location.hostname) {
      const oldHref = a.href;
      const newHref = endpoints.attachUrlLocale(oldHref);
      if (newHref !== oldHref) {
        // eslint-disable-next-line no-param-reassign
        a.href = newHref;
      }
    }
  };

  const localizeAllLinks = () => {
    const allLinks = document.links;
    for (const a of allLinks) {
      if (a instanceof HTMLAnchorElement) {
        addLocalePrefixToAnchorTag(a);
      }
    }
  };

  const rewriteDynamicLinksOnClick = () => {
    // Don't turn into arrow function, it changes the behavior of 'this'
    // TODO: old, migrated code
    // eslint-disable-next-line prefer-arrow-callback
    $("body").on("click", "a", function onClick() {
      // @ts-expect-error `this` is assumed to be an `HTMLAnchorElement`
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      addLocalePrefixToAnchorTag(this);
    });
  };

  if (endpoints.supportLocalizedUrls) {
    $(document).ready(() => {
      localizeAllLinks();
      rewriteDynamicLinksOnClick();
    });
  }
} catch {
  // do nothing
}

addExternal(["Roblox", "core-scripts", "endpoints"], endpoints);
addExternal(["Roblox", "core-scripts", "format", "number"], fmtNumber);
addExternal(["Roblox", "core-scripts", "format", "string"], fmtString);
addExternal(["Roblox", "core-scripts", "http", "http"], http);
addExternal(["Roblox", "core-scripts", "http", "util"], httpUtil);
addExternal(["Roblox", "core-scripts", "util", "accessibility"], accessibility);
addExternal(["Roblox", "core-scripts", "util", "batchRequest"], batchRequest);
addExternal(["Roblox", "core-scripts", "util", "currentBrowser"], currentBrowser);
addExternal(["Roblox", "core-scripts", "util", "cursorPagination"], cursorPagination);
addExternal(["Roblox", "core-scripts", "util", "date"], date);
addExternal(["Roblox", "core-scripts", "util", "defer"], defer);
addExternal(["Roblox", "core-scripts", "util", "pageName"], pageName);
addExternal(["Roblox", "core-scripts", "util", "ready"], ready);
addExternal(["Roblox", "core-scripts", "util", "url"], url);

addExternal("CoreUtilities", { ...CoreUtilities });
addLegacyExternal(["Roblox", "Endpoints"], endpoints);

addExternal(["Roblox", "core-scripts", "auth", "boundAuth"], boundAuth);
addExternal(["Roblox", "core-scripts", "auth", "crypto"], crypto);
addExternal(["Roblox", "core-scripts", "auth", "fido2"], fido2);
addExternal(["Roblox", "core-scripts", "auth", "hba"], hba);
addExternal(["Roblox", "core-scripts", "auth", "hybridResponse"], hybridResponse);
addExternal(["Roblox", "core-scripts", "dataStore"], dataStore);
addExternal(["Roblox", "core-scripts", "deepLink"], deepLink);
addExternal(["Roblox", "core-scripts", "entityUrl"], entityUrl);
addExternal(["Roblox", "core-scripts", "eventStream"], eventStream);
addExternal(["Roblox", "web-telemetry", "fire"], webTelemetry);
addExternal(["Roblox", "core-scripts", "game"], game);

addExternal(["Roblox", "core-scripts", "guac"], guac);
addLegacyExternal(["Roblox", "Guac"], guac);

addExternal(["Roblox", "core-scripts", "hybrid"], hybrid);
addExternal(["Roblox", "core-scripts", "localStorage", "localStorage"], localStorageService);
addExternal(["Roblox", "core-scripts", "localStorage", "keys"], localStorageKeys);
addExternal(["Roblox", "core-scripts", "paymentsFlow"], paymentsFlow);
addExternal(["Roblox", "core-scripts", "theme"], theme);
addExternal(["Roblox", "core-scripts", "util", "chat"], chat);
addExternal(["Roblox", "core-scripts", "util", "elementVisibility"], elementVisibility);
addExternal(["Roblox", "core-scripts", "util", "upsell"], upsell);
addExternal(["Roblox", "core-scripts", "util", "user"], user);

addExternal("CoreRobloxUtilities", { ...CoreRobloxUtilities });

addLegacyExternal(["Roblox", "DeepLinkService"], {
  parseDeeplink: deepLink.parseDeepLink,
  navigateToDeepLink: deepLink.navigateToDeepLink,
});
addLegacyExternal(["Roblox", "ShareLinks"], deepLink.ShareLinks);
addLegacyExternal(["Roblox", "ShareLinksType"], deepLink.ShareLinksType);

try {
  initReportingObserver();
} catch {
  // do nothing for now
}

try {
  heartbeatInit();
} catch {
  // do nothing for now
}

try {
  runDeviceProbeInBackground();
} catch {
  // do nothing for now
}

try {
  CoreRobloxUtilities.initializeGenericChallengeInterceptor();
} catch {
  // do nothing for now
}

try {
  initializeGamepadNavigation();
} catch {
  // do nothing for now
}

try {
  localStorageService.default.updateLocalStorageUsage();
} catch {
  // do nothing for now
}

try {
  // For CS site which loads CoreUtilities before document body
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (document.body != null) {
    initializeTheme();
  }
} catch {
  // do nothing for now
}
