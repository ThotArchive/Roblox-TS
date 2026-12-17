import { useQuery } from "@tanstack/react-query";
import ExperimentationService from "@rbx/experimentation";

const IARC_RATING_LOGO_LAYER = "Social.Friends";

/**
 * Rollout gate for the rating logo, read from the shared Social.Friends layer. Not an
 * experiment, so exposure is not logged. A missing layer, a missing parameter, or a failed
 * request all stay off, so no batch-rating-display request is sent until the parameter is on.
 */
export function useIarcRatingLogoIxp(): boolean {
  const { data } = useQuery({
    queryKey: [`ixp/${IARC_RATING_LOGO_LAYER}`],
    queryFn: async () => {
      try {
        return await ExperimentationService.getAllValuesForLayer(IARC_RATING_LOGO_LAYER);
      } catch {
        return {};
      }
    },
    staleTime: Infinity,
  });

  return data?.enableRatingLogo === true;
}
