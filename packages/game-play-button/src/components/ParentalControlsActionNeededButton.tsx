import React, { useCallback } from "react";
import ActionNeededButton from "./ActionNeededButton";
import LoadingButton from "./LoadingButton";
import SelfUpdateSettingModal from "./SelfUpdateSettingModal";
import RestrictedUnplayableModal from "./RestrictedUnplayableModal";
import useFetchParentalControlsUpsellData from "../hooks/useFetchParentalControlsUpsellData";
import useContextualParentalControlsUpsell from "../hooks/useContextualParentalControlsUpsell";
import { usePlayButtonTranslate } from "../hooks/usePlayButtonTranslate";
import {
  TAppsFlyerReferralProperties,
  type TPlayButtonPageContext,
} from "../types/playButtonTypes";

type TParentalControlsActionNeededButtonProps = {
  universeId: string;
  buttonClassName?: string;
  placeId: string;
  rootPlaceId?: string;
  privateServerLinkCode?: string;
  gameInstanceId?: string;
  eventProperties?: Record<string, string | number | undefined>;
  appsFlyerReferralProperties?: TAppsFlyerReferralProperties;
  pageContext: TPlayButtonPageContext;
  hasShownCompleteIarcRating?: boolean;
};

const ParentalControlsActionNeededButton = ({
  universeId,
  buttonClassName,
  placeId,
  rootPlaceId,
  privateServerLinkCode,
  gameInstanceId,
  eventProperties,
  appsFlyerReferralProperties,
  pageContext,
  hasShownCompleteIarcRating = false,
}: TParentalControlsActionNeededButtonProps) => {
  const translate = usePlayButtonTranslate();
  const { contentAgeRestriction, contentMaturityRating, isFetching, hasError } =
    useFetchParentalControlsUpsellData(universeId);

  const {
    launchPlayButtonUpsell,
    isSelfUpdateSettingModalOpen,
    navigateToAccountSettings,
    closeSelfUpdateSettingModal,
    isRestrictedUnplayableModalOpen,
    closeRestrictedUnplayableModal,
  } = useContextualParentalControlsUpsell(
    placeId,
    universeId,
    pageContext,
    rootPlaceId,
    privateServerLinkCode,
    gameInstanceId,
    eventProperties,
    appsFlyerReferralProperties,
    hasShownCompleteIarcRating,
  );

  const onPlayButtonClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      launchPlayButtonUpsell(contentAgeRestriction, contentMaturityRating, hasError);
    },
    [launchPlayButtonUpsell, contentAgeRestriction, contentMaturityRating, hasError],
  );

  if (!hasError && isFetching) {
    return (
      <LoadingButton buttonClassName={buttonClassName ?? "game-play-button-action-needed-lg"} />
    );
  }

  return (
    <React.Fragment>
      <ActionNeededButton onButtonClick={onPlayButtonClick} buttonClassName={buttonClassName} />
      {isSelfUpdateSettingModalOpen && (
        <SelfUpdateSettingModal
          isModalOpen={isSelfUpdateSettingModalOpen}
          navigateToAccountSettings={navigateToAccountSettings}
          closeModal={closeSelfUpdateSettingModal}
          translate={translate}
        />
      )}
      {isRestrictedUnplayableModalOpen && (
        <RestrictedUnplayableModal
          isModalOpen={isRestrictedUnplayableModalOpen}
          closeModal={closeRestrictedUnplayableModal}
          translate={translate}
        />
      )}
    </React.Fragment>
  );
};

ParentalControlsActionNeededButton.defaultProps = {
  buttonClassName: undefined,
  rootPlaceId: undefined,
  privateServerLinkCode: undefined,
  gameInstanceId: undefined,
  eventProperties: {},
  appsFlyerReferralProperties: {},
  hasShownCompleteIarcRating: false,
};

export default ParentalControlsActionNeededButton;
