import { EnvironmentUrls } from "@rbx/environment-urls";
import * as httpService from "@rbx/core-scripts/http";
import { descriptionWithoutInlineExpiration } from "@rbx/marketplace-common/offer-expiration";
import { toPurchasableRentalOptionDays } from "@rbx/marketplace-common/timed-option-purchases";
import type { DiscountInformation } from "../components/discountInformation";

export type CartPricingItemRequest = {
  collectibleItemId: string;
  isPermanent?: boolean;
  rentalDays?: number;
};

export type CartPricingRequest = {
  featureKey: string;
  items: CartPricingItemRequest[];
  unselectedOffers?: string[];
};

export type CartPricingAvailableOffer = {
  offerId: string;
  localizedDescription?: string;
  selected?: boolean;
  /** ISO-8601 UTC timestamp; when present, offer UI shows an "Ends …" badge. */
  expirationTimeUtc?: string;
};

export type CartPricingItemResponse = {
  collectibleItemId?: string;
  priceInRobux?: number;
  regularPriceInRobux?: number;
  discountInformation?: DiscountInformation | null;
};

export type CartPricingResponse = {
  items?: CartPricingItemResponse[];
  savingsSummary?: string;
  availableOffers?: CartPricingAvailableOffer[];
  errors?: Array<{ message?: string; code?: number }>;
};

export type MarketplaceOfferSelection = {
  offerId: string;
  localizedText: string;
  selected: boolean;
  /** ISO-8601 UTC timestamp from cart-pricing; drives the optional "Ends …" badge. */
  expirationTimeUtc?: string;
};

/** Feature key for marketplace-sales `/cart-pricing` on single-item purchase.
 * Confirm with marketplace-sales that this is the correct key for catalog item purchase
 * (sitetest currently uses `MARKETPLACE_CART`). */
export const MARKETPLACE_OFFERS_FEATURE_KEY = "MARKETPLACE_CART";

export function buildCartPricingItem(
  collectibleItemId: string,
  rentalOptionDays?: number | null,
): CartPricingItemRequest {
  const rentalDays = toPurchasableRentalOptionDays(rentalOptionDays);
  if (rentalDays != null && rentalDays > 0) {
    return { collectibleItemId, rentalDays };
  }

  return { collectibleItemId, isPermanent: true };
}

export function mapAvailableOffersToSelections(
  availableOffers: CartPricingAvailableOffer[] | null | undefined,
): MarketplaceOfferSelection[] {
  return (
    availableOffers?.reduce<MarketplaceOfferSelection[]>((selections, offer) => {
      const localizedText = offer.localizedDescription?.trim();
      if (offer.offerId && localizedText) {
        const expirationTimeUtc = offer.expirationTimeUtc?.trim() || undefined;
        selections.push({
          offerId: offer.offerId,
          // Drop the inline date only when the clock badge will actually render.
          localizedText: descriptionWithoutInlineExpiration(localizedText, expirationTimeUtc),
          selected: offer.selected ?? false,
          ...(expirationTimeUtc ? { expirationTimeUtc } : {}),
        });
      }
      return selections;
    }, []) ?? []
  );
}

export async function postCartPricing(
  request: CartPricingRequest,
): Promise<CartPricingResponse | null> {
  const urlConfig = {
    url: `${EnvironmentUrls.apiGatewayUrl}/marketplace-sales/v1/cart-pricing`,
    withCredentials: true,
  };

  try {
    const response = await httpService.post<CartPricingResponse>(urlConfig, request);

    if (response.status !== 200) {
      return null;
    }

    return response.data ?? null;
  } catch {
    return null;
  }
}

export default {
  buildCartPricingItem,
  mapAvailableOffersToSelections,
  postCartPricing,
  MARKETPLACE_OFFERS_FEATURE_KEY,
};
