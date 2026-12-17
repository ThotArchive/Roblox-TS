import environmentUrls from "@rbx/environment-urls";
import * as http from "@rbx/core-scripts/http";
import type { UrlConfig } from "@rbx/core-scripts/http";

export type RatingIconVariant = {
  contentId?: string;
  widthPx?: number;
  heightPx?: number;
  aspectRatio?: number;
  contentSource?: string;
};

export type DisplayRating = {
  universeId?: number | string;
  sourceType?: string;
  source?: string;
  rating?: string;
  fullIconVariant?: RatingIconVariant;
  minimizedIconVariant?: RatingIconVariant;
  localizedDescriptorStrings?: string[];
};

export type BatchGetRatingDisplayResponse = {
  displayRating?: DisplayRating[] | null;
};

/** A rating icon that is ready to draw. */
export type FullRatingIcon = {
  src: string;
  aspectRatio: number;
  /** Authority and rating, e.g. "ACB MA 15+". Empty when the response has neither. */
  alt: string;
};

const ROBLOX_ASSET_ID_PATTERN = /^rbxassetid:\/\/(\d+)$/;

/** JSON value of RatingSourceType.RATING_SOURCE_TYPE_RA. Only authority logos are shown. */
export const RATING_SOURCE_TYPE_RA = "RATING_SOURCE_TYPE_RA";

/**
 * Calls experience-guidelines-service v2beta1 batch-rating-display, the same endpoint the app
 * uses. EGS omits universes it has no rating for, so a missing entry means "no rating", not an
 * error.
 */
export async function fetchBatchRatingDisplay(
  universeIds: number[],
): Promise<BatchGetRatingDisplayResponse> {
  if (universeIds.length === 0) {
    return { displayRating: [] };
  }

  const urlConfig: UrlConfig = {
    url: `${environmentUrls.apiGatewayUrl}/experience-guidelines-service/v2beta1/batch-rating-display`,
    withCredentials: true,
    retryable: true,
  };
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- move to @rbx/core-lib/http
  const { data } = await http.post<BatchGetRatingDisplayResponse>(urlConfig, { universeIds });
  return data;
}

export function findDisplayRating(
  response: BatchGetRatingDisplayResponse,
  universeId: number,
): DisplayRating | null {
  return response.displayRating?.find(entry => Number(entry.universeId) === universeId) ?? null;
}

/** "PEGI 12" from the authority name and its rating. Either part alone is used when the other is missing. */
function ratingIconAltText(displayRating: DisplayRating): string {
  const source = typeof displayRating.source === "string" ? displayRating.source.trim() : "";
  const rating = typeof displayRating.rating === "string" ? displayRating.rating.trim() : "";
  return [source, rating].filter(part => part !== "").join(" ");
}

/**
 * Turns the full icon into something drawable, or null when there is nothing to draw.
 * Icon fields come straight from the response JSON, so the types are checked before use.
 */
export function getFullRatingIcon(
  displayRating: DisplayRating | null | undefined,
): FullRatingIcon | null {
  if (displayRating?.sourceType !== RATING_SOURCE_TYPE_RA) {
    return null;
  }

  const fullIcon = displayRating.fullIconVariant;
  const contentId: unknown = fullIcon?.contentId;
  const aspectRatio: unknown = fullIcon?.aspectRatio;
  if (
    typeof contentId !== "string" ||
    typeof aspectRatio !== "number" ||
    !(aspectRatio > 0) ||
    !Number.isFinite(aspectRatio)
  ) {
    return null;
  }

  const assetId = ROBLOX_ASSET_ID_PATTERN.exec(contentId)?.[1];
  if (assetId == null) {
    return null;
  }

  return {
    src: `${environmentUrls.assetDeliveryApi}/v1/asset?id=${assetId}`,
    aspectRatio,
    alt: ratingIconAltText(displayRating),
  };
}
