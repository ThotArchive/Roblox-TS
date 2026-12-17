import { window as browserWindow } from "@rbx/core-lib/browser";
import {
  ActionType as ActionTypeEnum,
  AUTH_CONTENT_TYPE,
  clientOnly,
  isDeepLinkUrl,
  readParam,
  resolveValidHttpUrl,
  type ActionType,
  type SduiActionHandlerConfig,
} from "@rbx/sdui-core";
import { resolveDeepLinkNavigator } from "@rbx/www-common/deep-link";
import {
  actionSequenceHandler,
  resolveActionSequenceHref,
  resolveActionSequenceTarget,
} from "../actions/actionSequence";
import {
  customAnalyticsEventTelemetryHandler,
  resolveCustomAnalyticsTelemetryHandlerName,
} from "../actions/customAnalyticsEvent";
import { loadMoreFromApiHandler } from "../actions/loadMoreFromApi";
import { refreshFeedEntryFromApiHandler } from "../actions/refreshFeedEntryFromApi";

/** Web-only `openBehavior` param for external links. Unset means `NewTab`. */
const OpenBehavior = {
  Default: "Default",
  NewTab: "NewTab",
} as const;

const navigateToDeepLinkHandler = clientOnly(async actionConfig => {
  const url = readParam(actionConfig.actionParams, "url");
  if (!isDeepLinkUrl(url)) {
    return;
  }

  const navigator = resolveDeepLinkNavigator();
  const handled = navigator ? await navigator.navigateToDeepLink(url) : false;
  if (!handled && browserWindow != null) {
    browserWindow.location.href = url;
  }
});

/**
 * Default action handlers shared by all SDUI pages.
 *
 * Navigation handlers also expose `resolveHref` so the renderer emits
 * `<a href>` for crawlable, right-clickable links; the `handler` runs at
 * click time (e.g. for programmatic navigation after analytics).
 *
 * Browser-dependent handlers are wrapped with `clientOnly()`, so this
 * module is safe to import in SSR. Consumers add page-specific handlers
 * through named registry modules before constructing the service graph.
 */
export const DEFAULT_ACTION_HANDLERS: Partial<Record<ActionType, SduiActionHandlerConfig>> = {
  [ActionTypeEnum.LINK]: {
    handler: navigateToDeepLinkHandler,
    resolveHref: params => {
      const url = readParam(params, "url");
      if (!url || isDeepLinkUrl(url)) return undefined;
      return url;
    },
  },

  [ActionTypeEnum.OPEN_EXTERNAL_LINK]: {
    // Web navigates directly: there is no leave-Roblox confirmation, so
    // onContinue is intentionally not executed (and no `continue` event is sent).
    // `roblox://` deep links are routed through `resolveDeepLinkNavigator()` on click.
    handler: navigateToDeepLinkHandler,
    resolveHref: params => resolveValidHttpUrl(readParam(params, "url")),
    resolveTarget: params =>
      readParam(params, "openBehavior", "open_behavior") === OpenBehavior.Default
        ? undefined
        : "_blank",
  },

  [ActionTypeEnum.OPEN_GAME_DETAILS]: {
    resolveHref: params => {
      const canonicalUrlPath = readParam(params, "canonicalUrlPath", "canonical_url_path");
      if (canonicalUrlPath) return canonicalUrlPath;

      const placeId = readParam(params, "placeId", "place_id");
      if (placeId) return `/games/${placeId}`;

      return undefined;
    },
  },

  [ActionTypeEnum.OPEN_BADGE_DETAILS]: {
    resolveHref: params => {
      const badgeId = readParam(params, "badgeId", "badge_id");
      return badgeId ? `/badges/${badgeId}` : undefined;
    },
  },

  // Pure-navigation: there is no click-time side effect to run, so the
  // `<a href>` produced by `resolveHref` does the entire job.
  [ActionTypeEnum.OPEN_ABUSE_REPORT]: {
    resolveHref: (params, ctx) => {
      const targetId = readParam(params, "targetId", "target_id");
      const abuseVector = readParam(params, "abuseVector", "abuse_vector");
      if (!targetId || !abuseVector) return undefined;

      const searchParams = new URLSearchParams({ targetId, abuseVector });
      // Source the current user from the registered auth store
      const submitterId = ctx.dataBinder.getField(AUTH_CONTENT_TYPE, ["userId"], "").value;
      if (typeof submitterId === "string" && submitterId) {
        searchParams.set("submitterId", submitterId);
      }
      const universeId = readParam(params, "universeId", "universe_id");
      if (universeId) searchParams.set("universeId", universeId);

      return `/report-abuse?${searchParams}`;
    },
  },

  // Play button fires its own telemetry; skip the default ItemAction event to avoid double-counting.
  [ActionTypeEnum.PLAY_BUTTON_CLICK]: {
    skipUnifiedLogging: true,
  },
  // This action is itself telemetry. Surface-specific typed overrides take precedence;
  // other event names use the generic sender, matching app's CustomAnalyticsEvent.
  [ActionTypeEnum.CUSTOM_ANALYTICS_EVENT]: {
    resolveTelemetryHandlerName: resolveCustomAnalyticsTelemetryHandlerName,
    telemetryHandler: customAnalyticsEventTelemetryHandler,
    skipUnifiedLogging: true,
  },
  [ActionTypeEnum.LOAD_MORE_FROM_API]: {
    handler: clientOnly(loadMoreFromApiHandler),
    skipUnifiedLogging: true,
  },
  [ActionTypeEnum.REFRESH_FEED_ENTRY_FROM_API]: {
    handler: clientOnly(refreshFeedEntryFromApiHandler),
  },

  // Each child action logs independently; the sequence itself has no unified itemAction.
  [ActionTypeEnum.ACTION_SEQUENCE]: {
    handler: clientOnly(actionSequenceHandler),
    skipUnifiedLogging: true,
    resolveHref: resolveActionSequenceHref,
    resolveTarget: resolveActionSequenceTarget,
  },
};
