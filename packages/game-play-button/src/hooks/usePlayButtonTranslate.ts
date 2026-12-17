import { useMemo } from "react";
import type { TranslateFunction } from "@rbx/core-scripts/react";
import { mergeTranslators, useTranslations } from "@rbx/www-common/i18n";
import { gamePlayButtonNamespaces } from "../constants/translations";

/**
 * The merged `translate` the Play button's components take, read from the nearest `use-intl`
 * provider, which must include `gamePlayButtonNamespaces`. A key in a later namespace wins, and a
 * missing key reads as `""`, like the legacy `withTranslations` map.
 */
export const usePlayButtonTranslate = (): TranslateFunction => {
  // One call per namespace: rules-of-hooks forbids mapping over the list.
  const [guestMode, visitGame, controls, experienceDetails, downloadLanding, build, friends] =
    gamePlayButtonNamespaces;
  const tGuestMode = useTranslations(guestMode);
  const tVisitGame = useTranslations(visitGame);
  const tControls = useTranslations(controls);
  const tExperienceDetails = useTranslations(experienceDetails);
  const tDownloadLanding = useTranslations(downloadLanding);
  const tBuild = useTranslations(build);
  const tFriends = useTranslations(friends);

  return useMemo(
    () =>
      // Latest first, so the first match is the one the legacy merge kept.
      mergeTranslators([
        tFriends,
        tBuild,
        tDownloadLanding,
        tExperienceDetails,
        tControls,
        tVisitGame,
        tGuestMode,
      ]),
    [tGuestMode, tVisitGame, tControls, tExperienceDetails, tDownloadLanding, tBuild, tFriends],
  );
};
