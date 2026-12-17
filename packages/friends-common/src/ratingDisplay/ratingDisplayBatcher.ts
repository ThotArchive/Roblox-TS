import { batchQuery } from "@rbx/core-lib/promise";
import { fetchBatchRatingDisplay, findDisplayRating, type DisplayRating } from "./ratingDisplay";

const BATCH_DELAY_MS = 10;
const MAX_BATCH_SIZE = 50;

/**
 * Coalesces concurrent per-universe lookups into one batch-rating-display call.
 * Resolves to that universe's rating, or null when EGS has none to show.
 */
export const requestRatingDisplay = batchQuery(
  { delay: BATCH_DELAY_MS, maxSize: MAX_BATCH_SIZE },
  (universeIds: number[]) => fetchBatchRatingDisplay(universeIds),
  (response, universeId: number): DisplayRating | null => findDisplayRating(response, universeId),
);
