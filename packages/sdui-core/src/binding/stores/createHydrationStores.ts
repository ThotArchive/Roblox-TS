import type { Capability } from "@rbx/service-contracts-proto/roblox/apppageplatform/shared/v1beta1/capability_pb.js";
import type { HydrationStore, TranslateFunction } from "../../types";
import { AUTH_CONTENT_TYPE, AuthStore } from "./contentStores/AuthStore";
import { BADGE_CONTENT_TYPE, BadgeStore } from "./contentStores/BadgeStore";
import { CAPABILITY_CONTENT_TYPE, CapabilityStore } from "./contentStores/CapabilityStore";
import {
  CLIENT_PAGE_SCOPE_CONTENT_TYPE,
  ClientPageScopeStore,
} from "./contentStores/ClientPageScopeStore";
import { CREATOR_CONTENT_TYPE, CreatorStore } from "./contentStores/CreatorStore";
import {
  LOCALIZED_LITERALS_CONTENT_TYPE,
  LocalizedLiteralsStore,
} from "./contentStores/LocalizedLiteralsStore";
import {
  MARKETPLACE_ASSET_CONTENT_TYPE,
  MarketplaceAssetStore,
} from "./contentStores/MarketplaceAssetStore";
import {
  MARKETPLACE_BUNDLE_CONTENT_TYPE,
  MarketplaceBundleStore,
} from "./contentStores/MarketplaceBundleStore";
import { POLICY_CONTENT_TYPE, PolicyStore } from "./contentStores/PolicyStore";
import { QUERY_PARAM_CONTENT_TYPE, QueryParamStore } from "./contentStores/QueryParamStore";
import { RESPONSIVE_CONTENT_TYPE, ResponsiveStore } from "./contentStores/ResponsiveStore";
import { SONG_CONTENT_TYPE, SongStore } from "./contentStores/SongStore";
import { UNIVERSE_CONTENT_TYPE, UniverseStore } from "./contentStores/UniverseStore";
import { USER_PROFILE_CONTENT_TYPE, UserProfileStore } from "./contentStores/UserProfileStore";

/**
 * Canonical set of hydration stores registered with the data binder, wired
 * automatically by `createSduiServices`. This is the single auditable site
 * for every content type the binder resolves at runtime — feature code has
 * no escape hatch to register additional stores.
 *
 * Lifetime depends on the runtime (decided by each store's `getInstance()`):
 *
 * - **Browser:** every store is a lazy process singleton
 * - **SSR (no `window`):** each call returns fresh instances, scoped to
 *   the calling `createSduiServices()` request.
 *
 * To add a new content type:
 *   1. Add `XyzStore.ts` under `contentStores/` extending `EntityStore` or
 *      `UnkeyedStore`, exporting `XYZ_CONTENT_TYPE` and an optional
 *      `XYZ_DEFAULT_PATHS`.
 *   2. Register `XyzStore.getInstance()` here under `XYZ_CONTENT_TYPE` —
 *      the base-class `getInstance()` handles the CSR/SSR split.
 *   3. Wire its default paths in `defaultPathsByContentType.ts`.
 *
 * Tests needing a different set go through `createSduiServicesForTesting`,
 * which is not re-exported from any package index.
 */
export function createHydrationStores(
  translate?: TranslateFunction,
  enabledCapabilities?: readonly Capability[],
): Readonly<Record<string, HydrationStore>> {
  return {
    [BADGE_CONTENT_TYPE]: BadgeStore.getInstance(),
    [CREATOR_CONTENT_TYPE]: CreatorStore.getInstance(),
    [SONG_CONTENT_TYPE]: SongStore.getInstance(),
    [UNIVERSE_CONTENT_TYPE]: UniverseStore.getInstance(translate),
    [MARKETPLACE_ASSET_CONTENT_TYPE]: MarketplaceAssetStore.getInstance(),
    [MARKETPLACE_BUNDLE_CONTENT_TYPE]: MarketplaceBundleStore.getInstance(),
    [USER_PROFILE_CONTENT_TYPE]: UserProfileStore.getInstance(),
    [RESPONSIVE_CONTENT_TYPE]: ResponsiveStore.getInstance(),
    [AUTH_CONTENT_TYPE]: AuthStore.getInstance(),
    [CAPABILITY_CONTENT_TYPE]:
      enabledCapabilities && enabledCapabilities.length > 0
        ? new CapabilityStore(enabledCapabilities)
        : CapabilityStore.getInstance(),
    [CLIENT_PAGE_SCOPE_CONTENT_TYPE]: ClientPageScopeStore.getInstance(),
    [LOCALIZED_LITERALS_CONTENT_TYPE]: LocalizedLiteralsStore.getInstance(),
    [QUERY_PARAM_CONTENT_TYPE]: QueryParamStore.getInstance(),
    [POLICY_CONTENT_TYPE]: PolicyStore.getInstance(),
  };
}
