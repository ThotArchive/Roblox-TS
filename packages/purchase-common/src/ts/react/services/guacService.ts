/**
 * Retrieves the GUAC configuration for the app policy bundle.
 * Multiple copies of this file exist in the codebase given that there currently is not a way
 * to share code across WebApps. If updating this file, please update all copies in the codebase.
 */
import { callBehaviour } from "@rbx/core-scripts/guac";

type AppPolicyResponse = {
  /**
   * `true` = hide Roblox Plus entrypoints. For the “off” / default case GUAC may omit this key
   * or set it to `null` or `false` (often omitted in network JSON) — all are treated as “allow”.
   */
  DisableRobloxPlusEntrypoints?: boolean | null;
  showInContextPersonalizedRecommendationsMarketplaceBuyRobux?: boolean | null;
  showInContextPersonalizedRecommendationsExperienceDetailsBuyRobux?: boolean | null;
};

export type RobuxUpsellPersonalizedRecommendationsPolicy = {
  showMarketplace: boolean;
  showExperienceDetails: boolean;
};

let responsePromise: Promise<AppPolicyResponse | null> | null = null;

function getAppPolicy(): Promise<AppPolicyResponse | null> {
  if (!responsePromise) {
    responsePromise = callBehaviour<AppPolicyResponse>("app-policy").catch(() => null);
  }
  return responsePromise;
}

function shouldDisableRobloxPlusEntrypointsFromAppPolicy(
  data: AppPolicyResponse | null | undefined,
): boolean {
  return data?.DisableRobloxPlusEntrypoints === true;
}

/**
 * Loads the GUAC (Great Universal App Configurator) configuration for the app policy.
 * This function does not throw errors and returns false if the request fails.
 *
 * @returns `true` only when `DisableRobloxPlusEntrypoints === true` (omitted / null are not
 *   treated as “disable”, matching typical GUAC emission).
 */
async function getDisableRobloxPlusEntrypoints(): Promise<boolean> {
  return shouldDisableRobloxPlusEntrypointsFromAppPolicy(await getAppPolicy());
}

/**
 * Whether the Robux upsell shows the Personalized recommendations entry point (EU DSA Article 38)
 * for Marketplace and Experience Details purchases. Does not throw; both are false if the request
 * fails.
 */
async function getRobuxUpsellPersonalizedRecommendationsPolicy(): Promise<RobuxUpsellPersonalizedRecommendationsPolicy> {
  const data = await getAppPolicy();
  return {
    showMarketplace: data?.showInContextPersonalizedRecommendationsMarketplaceBuyRobux === true,
    showExperienceDetails:
      data?.showInContextPersonalizedRecommendationsExperienceDetailsBuyRobux === true,
  };
}

export default {
  getDisableRobloxPlusEntrypoints,
  getRobuxUpsellPersonalizedRecommendationsPolicy,
};
