import environmentUrls from "@rbx/environment-urls";
import * as PageNames from "@rbx/page-names/names";
import { forViewer } from "../util/searchLinks";
import linkConstants from "./linkConstants";

export const getNavigationContainer = () => document.getElementById("navigation-container");
export default {
  debounceTimeout: 100,
  debouncedSearchInputMaxLength: 35,
  expiryTimeout: 5000,
  variationId: 1,
  trendingVariationId: 0,
  avatarAutocompleteQueryPaddingAmount: 10,
  requestSuggestionUrl: {
    url: `${environmentUrls.apiGatewayUrl}/games-autocomplete/v1/request-suggestion`,
    withCredentials: true,
  },
  getSuggestionUrl: {
    url: `${environmentUrls.apiGatewayUrl}/games-autocomplete/v1/get-suggestion/`,
    withCredentials: true,
  },
  avatarRequestSuggestionUrl: {
    url: `${environmentUrls.apiGatewayUrl}/autocomplete-avatar/v2/suggest`,
    withCredentials: true,
  },
  avatarRequestSuggestionCdnUrl: {
    url: `${environmentUrls.apiGatewayCdnUrl}/autocomplete-avatar/v2/suggest`,
    withCredentials: true,
  },
  englishLanguageCode: "en",
  avatarAutocompleteUrlLocations: [
    PageNames.Catalog,
    PageNames.Trades,
    PageNames.Inventory,
    PageNames.Avatar,
    PageNames.CatalogItem,
  ],
  avatarAutocompleteSuggestionLimit: 5,
  isSpecialTreatmentAutocompleteRestricted: (pathname: string, isAuthenticated: boolean): boolean =>
    forViewer(linkConstants.miscSearchLink, isAuthenticated)
      .flatMap(link => link.pageSort)
      .some(keyword => pathname.includes(keyword)),
} as const;
