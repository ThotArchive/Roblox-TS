import { window } from "@rbx/core-lib/browser";
import type { DeepLinkNavigator } from "./navigator";
import { getDeepLinkNavigator } from "./registry";

type DotNetDeepLink = {
  navigateToDeepLink?: (url: string) => Promise<boolean>;
};

type WindowWithRoblox = {
  Roblox?: { "core-scripts"?: { deepLink?: DotNetDeepLink } };
};

const getDotNetDeepLinkNavigator = (): DeepLinkNavigator | null => {
  // window.Roblox["core-scripts"].deepLink is the legacy .NET global boundary (defined in @rbx/externals).
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const navigateToDeepLink = (window as unknown as WindowWithRoblox | undefined)?.Roblox?.[
    "core-scripts"
  ]?.deepLink?.navigateToDeepLink;
  return typeof navigateToDeepLink === "function" ? { navigateToDeepLink } : null;
};

/**
 * The page's deep-link navigator: the one the Next.js host registered, or .NET's
 * `window.Roblox["core-scripts"].deepLink` global. Returns `null` during SSR or
 * when neither is available.
 */
export const resolveDeepLinkNavigator = (): DeepLinkNavigator | null => {
  if (window == null) {
    return null;
  }
  const registered = getDeepLinkNavigator();
  if (registered != null) {
    return registered;
  }
  return getDotNetDeepLinkNavigator();
};
