import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getFullRatingIcon, type FullRatingIcon } from "./ratingDisplay";
import { requestRatingDisplay } from "./ratingDisplayBatcher";
import { useIarcRatingLogoIxp } from "./useIarcRatingLogoIxp";

const STALE_TIME_MS = 5 * 60 * 1000;

export const ratingDisplayQueryKey = (universeId: number) =>
  ["experienceGuidelinesRatingDisplay", universeId] as const;

/**
 * Full rating icon for a universe, or null when there is nothing to draw: the rating logo is
 * off, the universe id is missing, the request is in flight or failed, or EGS returned no
 * drawable IARC icon. The IXP gate keeps batch-rating-display from being called until EGS
 * ships the handler. getFullRatingIcon drops anything that is not an authority logo.
 */
export function useFullRatingIcon(universeId: number | null | undefined): FullRatingIcon | null {
  const isRatingLogoEnabled = useIarcRatingLogoIxp();
  const validUniverseId = universeId != null && universeId > 0 ? universeId : null;

  const { data: displayRating } = useQuery({
    queryKey: ratingDisplayQueryKey(validUniverseId ?? 0),
    queryFn: () => requestRatingDisplay(validUniverseId ?? 0),
    enabled: validUniverseId !== null && isRatingLogoEnabled,
    staleTime: STALE_TIME_MS,
    retry: 1,
  });

  return useMemo(() => {
    if (validUniverseId === null || !isRatingLogoEnabled) {
      return null;
    }
    return getFullRatingIcon(displayRating);
  }, [validUniverseId, isRatingLogoEnabled, displayRating]);
}
