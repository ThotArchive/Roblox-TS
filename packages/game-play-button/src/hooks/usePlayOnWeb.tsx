import type React from "react";
import { useCallback } from "react";
import { openPlayOnWeb, type TOpenPlayOnWebParams } from "../utils/openPlayOnWeb";
import useLaunchGameWithPlayableUxTreatment from "./useLaunchGameWithPlayableUxTreatment";
import type { TPlayButtonPageContext } from "../types/playButtonTypes";

/**
 * Returns play on web along with the treatment modal to use if it exists.
 * The caller needs to display the treatment modal.
 */
const usePlayOnWeb = (
  {
    placeId,
    rootPlaceId,
    universeId,
    privateServerLinkCode,
    gameInstanceId,
    eventProperties,
    wasmJoinId,
    joinData,
    eventContext,
    source,
    onOpened,
    showedMaturityRating,
  }: TOpenPlayOnWebParams,
  pageContext: TPlayButtonPageContext,
): { playOnWeb: () => void; playableUxTreatmentModal: React.ReactNode } => {
  const doGameLaunch = useCallback(() => {
    openPlayOnWeb({
      placeId,
      rootPlaceId,
      universeId,
      privateServerLinkCode,
      gameInstanceId,
      eventProperties,
      wasmJoinId,
      joinData,
      eventContext,
      source,
      onOpened,
      showedMaturityRating,
    });
  }, [
    placeId,
    rootPlaceId,
    universeId,
    privateServerLinkCode,
    gameInstanceId,
    eventProperties,
    wasmJoinId,
    joinData,
    eventContext,
    source,
    onOpened,
    showedMaturityRating,
  ]);

  const { doGameLaunchWithPlayableUxTreatment, playableUxTreatmentModal } =
    useLaunchGameWithPlayableUxTreatment(universeId, doGameLaunch, pageContext);

  return { playOnWeb: doGameLaunchWithPlayableUxTreatment, playableUxTreatmentModal };
};

export default usePlayOnWeb;
