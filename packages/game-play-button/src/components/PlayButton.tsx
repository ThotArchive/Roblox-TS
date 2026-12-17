import React, { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import classNames from "classnames";
import type { GetPlayOnWeb } from "@rbx/www-common/game-launch";
import {
  getInstallPrediction,
  type InstallPrediction,
  installStatusTelemetry,
} from "@rbx/www-common/install-status";
import { getCurrentUser } from "@rbx/www-common/user/client";
import { Button } from "@rbx/foundation-ui";
import * as NavigationService from "@rbx/navigation/auth-links";
import ExperimentationService from "@rbx/experimentation";
import { ValidHttpUrl } from "@rbx/core-scripts/util/url";
import { fireEvent } from "@rbx/www-common/event-tracker";
import playButtonConstants, {
  playButtonGamePlayIntentEventCtx,
  playOnWebFallbackDialogClickEventContext,
} from "../constants/playButtonConstants";
import { PlayabilityStatus } from "../constants/playabilityStatus";
import {
  buttonWidths,
  fuiButtonStyle,
  fullWidthClassName,
  TButtonWidth,
} from "../constants/buttonWidths";
import playButtonService from "../services/playButtonService";
import {
  PlayOnWebVariant,
  TAppsFlyerReferralProperties,
  TPlayabilityStatus,
  TPlayabilityStatuses,
  TPrivatePlaytestInfo,
  TShowAgeVerificationOverlayResponse,
  TUniversePlaceVoiceEnabledSettings,
  type TPlayButtonPageContext,
  type TPlayOnWebVariant,
} from "../types/playButtonTypes";
import {
  getJoindata,
  isPrivatePlaytestAvailable,
  handleShareLinkEventLogging,
  launchGame,
  launchLogin,
  launchSignup,
  startAvatarVideoOptInOverlayFlow,
  startVerificationFlow,
  startVoiceOptInOverlayFlow,
} from "../utils/playButtonUtils";
import ExperienceApprovalActionNeededButton from "./ExperienceApprovalActionNeededButton";
import ParentalControlsActionNeededButton from "./ParentalControlsActionNeededButton";
import PurchaseButton from "./PurchaseButtonContainer";
import { DemoButton } from "./DemoButton";
import PlayOnWebButton from "./PlayOnWebButton";
import { PlaytestButton } from "./PlaytestButton";
import {
  getSecondaryPlayButton,
  StackedPlayButtons,
  type TSecondaryPlayButtonCase,
} from "./SecondaryPlayButton";
import UnplayableButton from "./UnplayableButton";
import useLaunchGameWithPlayableUxTreatment from "../hooks/useLaunchGameWithPlayableUxTreatment";
import useMobileWebSignupForPlay from "../hooks/useMobileWebSignupForPlay";
import usePurchaseProductData from "../hooks/usePurchaseProductData";
import usePlayOnWeb from "../hooks/usePlayOnWeb";
import useWasmJoinId from "../hooks/useWasmJoinId";
import { openPlayOnWeb } from "../utils/openPlayOnWeb";
import { AgeCheckNeededButton } from "./AgeCheckNeededButton";
import LoadingButton from "./LoadingButton";
import "./playButton.css";

const { counterEvents, avatarChatUpsellLayer, avatarChatUpsellLayerU13 } = playButtonConstants;

const getShowIdentityVerificationFlow = async (
  universeId: string,
): Promise<TShowAgeVerificationOverlayResponse> => {
  const defaultUniverseSettings: TUniversePlaceVoiceEnabledSettings = {
    isUniverseEnabledForVoice: false,
    isUniverseEnabledForAvatarVideo: false,
  };

  if (getCurrentUser() === undefined) {
    return {
      elegibleToSeeVoiceUpsell: false,
      universePlaceVoiceEnabledSettings: defaultUniverseSettings,
      showAgeVerificationOverlay: false,
      showVoiceOptInOverlay: false,
      showAvatarVideoOptInOverlay: false,
      requireExplicitVoiceConsent: true,
      useCameraU13Design: false,
      useVoiceUpsellV2Design: false,
    };
  }

  const {
    playButtonOverlayWebFlag,
    voiceOptInWebFlag,
    cameraOptInWebFlag: cameraOptInWebFlagO13,
    cameraOptInWebFlagU13,
    requireExplicitVoiceConsent,
    useCameraU13Design,
    useVoiceUpsellV2Design,
  } = await playButtonService.getGuacPlayButtonUI(); // TODO(ACCMAN-4355): migrate to useGuacPlayButtonUI hook for caching

  // TODO: remove this check if playButtonOverlayWebFlag is always true
  if (!playButtonOverlayWebFlag && !(voiceOptInWebFlag || cameraOptInWebFlagO13)) {
    return {
      elegibleToSeeVoiceUpsell: false,
      universePlaceVoiceEnabledSettings: defaultUniverseSettings,
      showAgeVerificationOverlay: false,
      showVoiceOptInOverlay: false,
      showAvatarVideoOptInOverlay: false,
      requireExplicitVoiceConsent,
      useCameraU13Design,
      useVoiceUpsellV2Design,
    };
  }

  const {
    showAgeVerificationOverlay,
    showVoiceOptInOverlay,
    showAvatarVideoOptInOverlay,
    elegibleToSeeVoiceUpsell,
    universePlaceVoiceEnabledSettings,
  } = await playButtonService.getShowAgeVerificationOverlay(universeId);

  let shouldShowUpsellO13 = false;
  let shouldShowUpsellU13 = false;

  // TODO: old, migrated code
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (ExperimentationService.getAllValuesForLayer) {
    shouldShowUpsellO13 = Boolean(
      (await ExperimentationService.getAllValuesForLayer(avatarChatUpsellLayer)).ShouldShowUpsell,
    );

    shouldShowUpsellU13 = Boolean(
      (await ExperimentationService.getAllValuesForLayer(avatarChatUpsellLayerU13))
        .ShouldShowUpsell,
    );
  }

  return {
    elegibleToSeeVoiceUpsell,
    universePlaceVoiceEnabledSettings,
    showAgeVerificationOverlay: playButtonOverlayWebFlag && showAgeVerificationOverlay,
    showVoiceOptInOverlay: voiceOptInWebFlag && showVoiceOptInOverlay,
    showAvatarVideoOptInOverlay:
      showAvatarVideoOptInOverlay &&
      ((cameraOptInWebFlagO13 && shouldShowUpsellO13) ||
        (cameraOptInWebFlagU13 && shouldShowUpsellU13)),
    requireExplicitVoiceConsent,
    useCameraU13Design,
    useVoiceUpsellV2Design,
  };
};

const EMPTY_OBJECT = {} as const;

// Primary statuses Play Demo may appear alongside.
const demoPrimaryStatuses: ReadonlySet<TPlayabilityStatus> = new Set<TPlayabilityStatus>([
  PlayabilityStatus.PurchaseRequired,
  PlayabilityStatus.FiatPurchaseRequired,
  PlayabilityStatus.FiatPurchaseDeviceRestricted,
  PlayabilityStatus.ContextualPlayabilityRegionalAvailability,
]);

// Primary statuses Playtest may appear alongside.
const playtestPrimaryStatuses: ReadonlySet<TPlayabilityStatus> = new Set<TPlayabilityStatus>(
  Object.values(PlayabilityStatus).filter(status => status !== PlayabilityStatus.GuestProhibited),
);

// Primary statuses Play on Web may appear alongside.
const playOnWebPrimaryStatuses: ReadonlySet<TPlayabilityStatus> = new Set<TPlayabilityStatus>([
  PlayabilityStatus.Playable,
]);

export type OverflowMenuProps = {
  universeId: string;
  onPlayOnWeb: () => void;
};

export type TPlayButtonProps = {
  universeId: string;
  placeId: string;
  rootPlaceId?: string;
  privateServerLinkCode?: string;
  gameInstanceId?: string;
  iconClassName?: string;
  buttonWidth?: TButtonWidth;
  buttonClassName?: string;
  eventProperties?: Record<string, string | number | undefined>;
  appsFlyerReferralProperties?: TAppsFlyerReferralProperties;
  status: TPlayabilityStatuses["Playable"] | TPlayabilityStatuses["GuestProhibited"];
  disableLoadingState?: boolean;
  skipPlayabilityFetch?: boolean;
  buttonText?: string | undefined;
  hideIcon?: boolean;
  analyticsCallback?: () => void;
  pageContext: TPlayButtonPageContext;
  /** Play on Web for the install dialog to offer if the app doesn't start. */
  getPlayOnWeb?: GetPlayOnWeb;
  /** With `getPlayOnWeb`, the install dialog offers Play on Web and Download. */
  offersDownload?: boolean;
  /**
   * Called first on a Playable click, inside the click. `true` means it opened Play on Web
   * instead, so the click doesn't launch the app.
   */
  playOnWebInstead?: () => boolean;
  // Set true when the caller has already shown the complete IARC rating before launch.
  hasShownCompleteIarcRating?: boolean;
  renderOverflowMenu?: (props: OverflowMenuProps) => ReactNode;
};

// Uses the host's QueryClientProvider, like usePlayabilityStatus, which every host already calls.
export const PlayButton = ({
  universeId,
  placeId,
  rootPlaceId,
  privateServerLinkCode,
  gameInstanceId,
  status,
  eventProperties = EMPTY_OBJECT,
  appsFlyerReferralProperties = EMPTY_OBJECT,
  iconClassName = "icon icon-filled-play-large size-700",
  buttonWidth = buttonWidths.full,
  buttonClassName = "game-play-button-lg",
  disableLoadingState = false,
  skipPlayabilityFetch = false,
  buttonText = undefined,
  hideIcon = false,
  analyticsCallback = undefined,
  pageContext,
  getPlayOnWeb,
  offersDownload = false,
  playOnWebInstead,
  hasShownCompleteIarcRating = false,
}: TPlayButtonProps): React.JSX.Element => {
  const [isExperienceVoiceEnabled, setIsExperienceVoiceEnabled] = useState<boolean | undefined>(
    undefined,
  );
  const [showVerification, setShowVerification] = useState<boolean | undefined>(undefined);
  const [elegibleToSeeVoiceUpsell, setElegibleToSeeVoiceUpsell] = useState<boolean | undefined>(
    undefined,
  );
  const [showVoiceOptIn, setShowVoiceOptIn] = useState<boolean | undefined>(undefined);
  const [showAvatarVideoOptIn, setShowAvatarVideoOptIn] = useState<boolean | undefined>(undefined);
  const [requireExplicitVoiceConsent, setRequireExplicitVoiceConsent] = useState<
    boolean | undefined
  >(undefined);
  const [useCameraU13Design, setUseCameraU13Design] = useState<boolean | undefined>(undefined);
  const [useVoiceUpsellV2Design, setUseVoiceUpsellV2Design] = useState<boolean | undefined>(
    undefined,
  );

  const { data: isVNGRedirectEnabled } = useQuery({
    queryKey: ["tryGetIsVNGLandingRedirectEnabled"],
    queryFn: NavigationService.tryGetIsVNGLandingRedirectEnabled,
    retry: false,
  });

  useEffect(() => {
    const fetchShowIdentityVerificationFlow = async () => {
      try {
        const showIdentityVerificationFlow = await getShowIdentityVerificationFlow(universeId);
        setIsExperienceVoiceEnabled(
          // TODO: old, migrated code
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          showIdentityVerificationFlow.universePlaceVoiceEnabledSettings
            .isUniverseEnabledForVoice ?? false,
        );
        setElegibleToSeeVoiceUpsell(showIdentityVerificationFlow.elegibleToSeeVoiceUpsell);
        setShowVerification(showIdentityVerificationFlow.showAgeVerificationOverlay);
        setShowVoiceOptIn(showIdentityVerificationFlow.showVoiceOptInOverlay);
        setShowAvatarVideoOptIn(showIdentityVerificationFlow.showAvatarVideoOptInOverlay);
        setRequireExplicitVoiceConsent(showIdentityVerificationFlow.requireExplicitVoiceConsent);
        setUseCameraU13Design(showIdentityVerificationFlow.useCameraU13Design);
        setUseVoiceUpsellV2Design(showIdentityVerificationFlow.useVoiceUpsellV2Design);
      } catch {
        fireEvent(counterEvents.PlayButtonShowIdentificationError);
        setElegibleToSeeVoiceUpsell(false);
        setIsExperienceVoiceEnabled(false);
        setShowVerification(false);
        setShowVoiceOptIn(false);
        setShowAvatarVideoOptIn(false);
        setRequireExplicitVoiceConsent(true); // assume consent is required
        setUseCameraU13Design(false); // TODO: EXPR-907 clean up useCameraU13Design
        setUseVoiceUpsellV2Design(false);
      }
    };

    // eslint-disable-next-line no-void
    void fetchShowIdentityVerificationFlow();
    // TODO: old, migrated code
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doGameLaunch = useCallback(() => {
    handleShareLinkEventLogging(placeId, universeId);

    const joinData = {
      ...getJoindata(
        eventProperties.launchData != null ? String(eventProperties.launchData) : undefined,
      ),
      ...(getPlayOnWeb == null
        ? {}
        : { getPlayOnWeb, ...(offersDownload ? { offersDownload } : {}) }),
    };

    launchGame(
      placeId,
      rootPlaceId,
      privateServerLinkCode,
      gameInstanceId,
      eventProperties,
      joinData,
      appsFlyerReferralProperties,
      undefined,
      false,
      hasShownCompleteIarcRating,
    );
  }, [
    placeId,
    universeId,
    eventProperties,
    appsFlyerReferralProperties,
    rootPlaceId,
    privateServerLinkCode,
    gameInstanceId,
    getPlayOnWeb,
    offersDownload,
    hasShownCompleteIarcRating,
  ]);

  const { doGameLaunchWithPlayableUxTreatment, playableUxTreatmentModal } =
    useLaunchGameWithPlayableUxTreatment(
      universeId,
      doGameLaunch,
      pageContext,
      skipPlayabilityFetch,
    );

  const { isMobileWebSignupEnabled, logMobileWebSignupExposure } = useMobileWebSignupForPlay(
    status,
    pageContext,
    isVNGRedirectEnabled,
  );

  if (showVerification === undefined && !disableLoadingState) {
    return <LoadingButton buttonClassName={buttonClassName} buttonWidth={buttonWidth} />;
  }

  return (
    <React.Fragment>
      <Button
        data-testid="play-button"
        variant="Emphasis"
        style={fuiButtonStyle}
        className={classNames(fullWidthClassName(buttonWidth), buttonClassName)}
        // TODO: old, migrated code
        // eslint-disable-next-line @typescript-eslint/no-misused-promises
        onClick={async (e: React.MouseEvent<HTMLButtonElement>) => {
          e.preventDefault();
          e.stopPropagation();

          // Before any await, so the new tab opens within the click's user activation.
          if (status === PlayabilityStatus.Playable && playOnWebInstead?.() === true) {
            analyticsCallback?.();
            return;
          }

          if (status === PlayabilityStatus.Playable) {
            if (elegibleToSeeVoiceUpsell && isExperienceVoiceEnabled) {
              const layerName = "SocialVoice.VoiceUpsell";
              // you must fetch ixp layer values before sending exposure event.
              const ixpPromise = ExperimentationService.getAllValuesForLayer(layerName);
              ixpPromise
                .then(() => {
                  ExperimentationService.logLayerExposure(layerName);
                })
                .catch(() => {
                  console.error("error logging exposure event in play-join");
                });
            }

            if (showVerification) {
              const [_, didVerifyAge] = await startVerificationFlow();
              if (didVerifyAge) {
                setShowVerification(false);
              }
            } else if (showVoiceOptIn) {
              const success = await startVoiceOptInOverlayFlow(
                requireExplicitVoiceConsent ?? true,
                useVoiceUpsellV2Design ?? false,
              );
              if (success) {
                setShowVoiceOptIn(false);
              }
            } else if (showAvatarVideoOptIn) {
              const success = await startAvatarVideoOptInOverlayFlow(
                requireExplicitVoiceConsent ?? true,
                useCameraU13Design ?? true,
              );
              if (success) {
                setShowAvatarVideoOptIn(false);
              }
            }

            doGameLaunchWithPlayableUxTreatment();
          } else if (
            // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
            status === PlayabilityStatus.GuestProhibited
          ) {
            // if it is vng, redirect user to login page directly
            if (isVNGRedirectEnabled) {
              // redirct to login page
              NavigationService.navigateToLoginWithRedirect();
            } else {
              logMobileWebSignupExposure();
              if (isMobileWebSignupEnabled) {
                launchSignup(placeId);
              } else {
                launchLogin(placeId, appsFlyerReferralProperties, hasShownCompleteIarcRating);
              }
            }
          }

          if (analyticsCallback) {
            analyticsCallback();
          }
        }}
      >
        {!hideIcon && <span className={iconClassName} />}
        {buttonText && <span className="play-button-text">{buttonText}</span>}
      </Button>
      <div id="id-verification-container" />
      {playableUxTreatmentModal}
    </React.Fragment>
  );
};

type TMagicPlayButtonProps = Omit<
  TPlayButtonProps,
  "status" | "getPlayOnWeb" | "offersDownload" | "playOnWebInstead"
> & {
  wasmJoinId: string | undefined;
};

/**
 * The `MagicButton` variant's Play button. It looks like the Play button, and its click reads the
 * install prediction: `not-installed` opens Play on Web in a new tab, inside the click. `installed`
 * and `unknown` launch the app like the Play button, and if the app hasn't started by the install
 * dialog's last read, the dialog offers Play on Web and Download. Play on Web needs the user's
 * WASM join ID; without it every click launches the app, and the dialog offers Download only.
 */
const MagicPlayButton = ({
  wasmJoinId,
  renderOverflowMenu,
  ...playButtonProps
}: TMagicPlayButtonProps): React.JSX.Element => {
  const {
    placeId,
    rootPlaceId,
    universeId,
    privateServerLinkCode,
    gameInstanceId,
    eventProperties,
    hasShownCompleteIarcRating,
  } = playButtonProps;
  // The Play click already went through the playable UX treatment, so the dialog's Play on Web
  // opens the tab directly. The dialog reads it after the click, so it's read through a ref.
  const playOnWebRef = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    playOnWebRef.current = wasmJoinId
      ? () => {
          openPlayOnWeb({
            placeId,
            rootPlaceId,
            universeId,
            privateServerLinkCode,
            gameInstanceId,
            eventProperties,
            wasmJoinId,
            eventContext: playOnWebFallbackDialogClickEventContext,
            source: "playOnWebFallbackDialog",
            showedMaturityRating: hasShownCompleteIarcRating,
          });
        }
      : undefined;
  }, [
    wasmJoinId,
    placeId,
    rootPlaceId,
    universeId,
    privateServerLinkCode,
    gameInstanceId,
    eventProperties,
    hasShownCompleteIarcRating,
  ]);
  const getPlayOnWeb = useCallback<GetPlayOnWeb>(() => playOnWebRef.current, []);

  // The click's prediction, logged with the join attempt once Play on Web opens. The launcher logs
  // the clicks that launch the app, with the Play button's origin as the surface; a click routed to
  // WASM logs the same surface, so the two routes compare by surface.
  const predictionAtClick = useRef<InstallPrediction | null>(null);
  const reportPlayOnWebClick = useCallback(({ joinAttemptId }: { joinAttemptId?: string }) => {
    const prediction = predictionAtClick.current;
    if (prediction == null) {
      return;
    }
    predictionAtClick.current = null;
    installStatusTelemetry.onClick({
      prediction,
      routed: "wasm",
      surface: playButtonGamePlayIntentEventCtx,
      launchType: "startGame",
      ...(joinAttemptId == null ? {} : { joinAttemptId }),
    });
  }, []);
  // With the playable UX treatment, like the Play on Web button.
  const { playOnWeb, playableUxTreatmentModal } = usePlayOnWeb(
    {
      placeId,
      rootPlaceId,
      universeId,
      privateServerLinkCode,
      gameInstanceId,
      eventProperties,
      wasmJoinId,
      onOpened: reportPlayOnWebClick,
      source: "magicPlayButton",
      showedMaturityRating: hasShownCompleteIarcRating,
    },
    playButtonProps.pageContext,
  );
  const playOnWebInstead = useCallback(() => {
    if (!wasmJoinId) {
      return false;
    }
    const prediction = getInstallPrediction();
    if (prediction.state !== "not-installed") {
      return false;
    }
    predictionAtClick.current = prediction;
    playOnWeb();
    return true;
  }, [wasmJoinId, playOnWeb]);
  const {
    playOnWeb: playOnWebOverflowMenu,
    playableUxTreatmentModal: overflowMenuPlayableUxTreatmentModal,
  } = usePlayOnWeb(
    {
      placeId,
      rootPlaceId,
      universeId,
      privateServerLinkCode,
      gameInstanceId,
      eventProperties,
      wasmJoinId,
      eventContext: "playOnWebOverflowMenuClick",
      source: "playOnWebOverflowMenu",
      showedMaturityRating: hasShownCompleteIarcRating,
    },
    playButtonProps.pageContext,
  );

  return (
    <React.Fragment>
      <PlayButton
        {...playButtonProps}
        status={PlayabilityStatus.Playable}
        getPlayOnWeb={getPlayOnWeb}
        offersDownload
        playOnWebInstead={playOnWebInstead}
      />
      {playableUxTreatmentModal}
      {overflowMenuPlayableUxTreatmentModal}
      {wasmJoinId && renderOverflowMenu?.({ universeId, onPlayOnWeb: playOnWebOverflowMenu })}
    </React.Fragment>
  );
};

export type TDefaultPlayButtonProps = {
  placeId: string;
  rootPlaceId?: string;
  universeId: string;
  privateServerLinkCode?: string;
  gameInstanceId?: string;
  refetchPlayabilityStatus: () => void;
  playabilityStatus: TPlayabilityStatus | undefined;
  demoModeAvailable?: boolean;
  privatePlaytestInfo?: TPrivatePlaytestInfo;
  creatorId?: number;
  hideButtonText?: boolean;
  eventProperties?: Record<string, number | string | undefined>;
  appsFlyerReferralProperties?: TAppsFlyerReferralProperties;
  disableLoadingState?: boolean;
  skipPlayabilityFetch?: boolean;
  buttonClassName?: string;
  iconClassName?: string;
  purchaseIconClassName?: string;
  unplayableIconClassName?: string;
  redirectPurchaseUrl?: ValidHttpUrl;
  showDefaultPurchaseText?: boolean;
  shouldShowVpcPlayButtonUpsells?: boolean;
  playabilityStatusCtaOverrides?: Partial<
    Record<
      TPlayabilityStatuses["Playable"] | TPlayabilityStatuses["GuestProhibited"],
      React.ReactElement
    >
  >;
  pageContext: TPlayButtonPageContext;
  playOnWebVariant?: TPlayOnWebVariant;
  // Set true when the caller has already shown the complete IARC rating before launch.
  hasShownCompleteIarcRating?: boolean;
  renderOverflowMenu?: (props: OverflowMenuProps) => ReactNode;
};

export const DefaultPlayButton = ({
  placeId,
  rootPlaceId,
  universeId,
  privateServerLinkCode,
  gameInstanceId,
  refetchPlayabilityStatus,
  playabilityStatus,
  demoModeAvailable,
  privatePlaytestInfo,
  creatorId,
  hideButtonText,
  eventProperties = EMPTY_OBJECT,
  appsFlyerReferralProperties = EMPTY_OBJECT,
  disableLoadingState,
  skipPlayabilityFetch,
  buttonClassName,
  iconClassName,
  purchaseIconClassName,
  unplayableIconClassName,
  redirectPurchaseUrl,
  showDefaultPurchaseText,
  shouldShowVpcPlayButtonUpsells,
  playabilityStatusCtaOverrides,
  pageContext,
  playOnWebVariant = PlayOnWebVariant.None,
  hasShownCompleteIarcRating = false,
  renderOverflowMenu,
}: TDefaultPlayButtonProps): React.JSX.Element => {
  // Share the purchase button's product-data loading (react-query dedupes the
  // fetch) so the secondary button is withheld until the purchase button is ready,
  // rather than showing next to a spinner.
  const isPurchaseStatus =
    playabilityStatus === PlayabilityStatus.PurchaseRequired ||
    playabilityStatus === PlayabilityStatus.FiatPurchaseRequired;
  const {
    isLoading: isPurchaseProductLoading,
    productInfo,
    productDetails,
  } = usePurchaseProductData(universeId, placeId, isPurchaseStatus);

  const isPlaytestAvailable = isPrivatePlaytestAvailable(privatePlaytestInfo);
  const { wasmJoinId, isLoading: isWasmJoinIdLoading } = useWasmJoinId();

  // Secondary CTAs that can stack under the primary button. Each case lists the primary
  // statuses it may appear alongside; the first enabled match is shown.
  const secondaryPlayButtonCases: TSecondaryPlayButtonCase[] = [
    {
      isEnabled: isPlaytestAvailable,
      primaryStatuses: playtestPrimaryStatuses,
      render: () => (
        <PlaytestButton
          universeId={universeId}
          placeId={placeId}
          rootPlaceId={rootPlaceId}
          creatorId={creatorId}
          // isEnabled guarantees privatePlaytestInfo is defined when this renders.
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          privatePlaytestInfo={privatePlaytestInfo!}
          refetchPlayabilityStatus={refetchPlayabilityStatus}
          pageContext={pageContext}
          eventProperties={eventProperties}
          appsFlyerReferralProperties={appsFlyerReferralProperties}
          hasShownCompleteIarcRating={hasShownCompleteIarcRating}
        />
      ),
    },
    {
      isEnabled: Boolean(demoModeAvailable),
      primaryStatuses: demoPrimaryStatuses,
      render: () => (
        <DemoButton
          universeId={universeId}
          placeId={placeId}
          rootPlaceId={rootPlaceId}
          privateServerLinkCode={privateServerLinkCode}
          gameInstanceId={gameInstanceId}
          eventProperties={eventProperties}
          appsFlyerReferralProperties={appsFlyerReferralProperties}
          hasShownCompleteIarcRating={hasShownCompleteIarcRating}
        />
      ),
    },
    {
      isEnabled: playOnWebVariant === PlayOnWebVariant.TwoButton,
      primaryStatuses: playOnWebPrimaryStatuses,
      render: () => (
        <PlayOnWebButton
          placeId={placeId}
          rootPlaceId={rootPlaceId}
          universeId={universeId}
          privateServerLinkCode={privateServerLinkCode}
          gameInstanceId={gameInstanceId}
          eventProperties={eventProperties}
          wasmJoinId={wasmJoinId}
          playOnWebVariant={PlayOnWebVariant.TwoButton}
          pageContext={pageContext}
          hasShownCompleteIarcRating={hasShownCompleteIarcRating}
        />
      ),
    },
  ];

  let primaryButton: React.JSX.Element;
  // Hides any secondary button while the primary button is still loading its data. (While
  // playability itself loads, getSecondaryPlayButton already returns null.)
  let isPrimaryButtonLoading = false;

  switch (playabilityStatus) {
    case undefined:
      if (!disableLoadingState) {
        primaryButton = <LoadingButton buttonClassName={buttonClassName} />;
        break;
      }

      primaryButton = (
        <PlayButton
          universeId={universeId}
          placeId={placeId}
          rootPlaceId={rootPlaceId}
          privateServerLinkCode={privateServerLinkCode}
          gameInstanceId={gameInstanceId}
          status={PlayabilityStatus.Playable}
          eventProperties={eventProperties}
          appsFlyerReferralProperties={appsFlyerReferralProperties}
          disableLoadingState={disableLoadingState}
          skipPlayabilityFetch={skipPlayabilityFetch}
          buttonClassName={buttonClassName}
          iconClassName={iconClassName}
          pageContext={pageContext}
          hasShownCompleteIarcRating={hasShownCompleteIarcRating}
        />
      );
      break;
    // CTA overrides are currently only honored for GuestProhibited and Playable.
    // Other statuses keep their dedicated buttons; expand this if new use cases appear.
    case PlayabilityStatus.GuestProhibited:
    case PlayabilityStatus.Playable: {
      const ctaOverride = playabilityStatusCtaOverrides?.[playabilityStatus];
      if (ctaOverride !== undefined) {
        primaryButton = ctaOverride;
        break;
      }

      // One Play button, with Play on Web in the install dialog if the app doesn't start
      if (
        playabilityStatus === PlayabilityStatus.Playable &&
        playOnWebVariant === PlayOnWebVariant.MagicButton
      ) {
        primaryButton = (
          <MagicPlayButton
            universeId={universeId}
            placeId={placeId}
            rootPlaceId={rootPlaceId}
            privateServerLinkCode={privateServerLinkCode}
            gameInstanceId={gameInstanceId}
            eventProperties={eventProperties}
            appsFlyerReferralProperties={appsFlyerReferralProperties}
            disableLoadingState={disableLoadingState}
            skipPlayabilityFetch={skipPlayabilityFetch}
            buttonClassName={buttonClassName}
            iconClassName={iconClassName}
            pageContext={pageContext}
            hasShownCompleteIarcRating={hasShownCompleteIarcRating}
            wasmJoinId={wasmJoinId}
            renderOverflowMenu={renderOverflowMenu}
          />
        );
        break;
      }

      // Play on Web replaces the Play button
      if (
        playabilityStatus === PlayabilityStatus.Playable &&
        playOnWebVariant === PlayOnWebVariant.OneButton
      ) {
        if (isWasmJoinIdLoading && !disableLoadingState) {
          primaryButton = <LoadingButton buttonClassName={buttonClassName} />;
          isPrimaryButtonLoading = true;
          break;
        }

        if (wasmJoinId) {
          primaryButton = (
            <PlayOnWebButton
              placeId={placeId}
              rootPlaceId={rootPlaceId}
              universeId={universeId}
              privateServerLinkCode={privateServerLinkCode}
              gameInstanceId={gameInstanceId}
              eventProperties={eventProperties}
              wasmJoinId={wasmJoinId}
              playOnWebVariant={PlayOnWebVariant.OneButton}
              pageContext={pageContext}
              hasShownCompleteIarcRating={hasShownCompleteIarcRating}
            />
          );
          break;
        }
      }

      primaryButton = (
        <PlayButton
          universeId={universeId}
          placeId={placeId}
          rootPlaceId={rootPlaceId}
          privateServerLinkCode={privateServerLinkCode}
          gameInstanceId={gameInstanceId}
          status={playabilityStatus}
          eventProperties={eventProperties}
          appsFlyerReferralProperties={appsFlyerReferralProperties}
          disableLoadingState={disableLoadingState}
          skipPlayabilityFetch={skipPlayabilityFetch}
          buttonClassName={buttonClassName}
          iconClassName={iconClassName}
          pageContext={pageContext}
          hasShownCompleteIarcRating={hasShownCompleteIarcRating}
        />
      );
      break;
    }
    case PlayabilityStatus.ContextualPlayabilityUnverifiedSeventeenPlusUser:
    case PlayabilityStatus.ContextualPlayabilityAgeCheckRequired:
      fireEvent(counterEvents.ActionNeeded);
      primaryButton = (
        <AgeCheckNeededButton
          universeId={universeId}
          buttonClassName={buttonClassName}
          playabilityStatus={playabilityStatus}
          pageContext={pageContext}
        />
      );
      break;
    case PlayabilityStatus.PurchaseRequired:
    case PlayabilityStatus.FiatPurchaseRequired: {
      // Fall back to an unplayable button (keeping the secondary button when available) when the
      // purchase data is inadequate, e.g. FiatPurchaseRequired with no fiat pricing.
      const hasAdequatePurchaseData =
        playabilityStatus === PlayabilityStatus.FiatPurchaseRequired
          ? Boolean(productDetails?.fiatPurchaseData)
          : Boolean(productInfo?.isForSale);

      if (!isPurchaseProductLoading && !hasAdequatePurchaseData) {
        fireEvent(counterEvents.Unplayable);

        primaryButton = (
          <UnplayableButton
            hideButtonText={hideButtonText}
            buttonClassName={buttonClassName}
            iconClassName={unplayableIconClassName}
          />
        );
        break;
      }

      primaryButton = (
        <PurchaseButton
          refetchPlayabilityStatus={refetchPlayabilityStatus}
          universeId={universeId}
          placeId={placeId}
          hideButtonText={hideButtonText}
          buttonClassName={buttonClassName}
          iconClassName={purchaseIconClassName}
          redirectPurchaseUrl={redirectPurchaseUrl}
          playabilityStatus={playabilityStatus}
          showDefaultPurchaseText={showDefaultPurchaseText}
          pageContext={pageContext}
        />
      );
      isPrimaryButtonLoading = isPurchaseProductLoading;
      break;
    }
    case PlayabilityStatus.FiatPurchaseDeviceRestricted:
    case PlayabilityStatus.ContextualPlayabilityRegionalAvailability:
      fireEvent(counterEvents.Unplayable);

      primaryButton = (
        <UnplayableButton
          hideButtonText={hideButtonText}
          buttonClassName={buttonClassName}
          iconClassName={unplayableIconClassName}
        />
      );
      break;
    case PlayabilityStatus.ContextualPlayabilityAgeRecommendationParentalControls:
      if (shouldShowVpcPlayButtonUpsells) {
        fireEvent(counterEvents.ActionNeeded);

        primaryButton = (
          <ParentalControlsActionNeededButton
            universeId={universeId}
            buttonClassName={buttonClassName}
            placeId={placeId}
            rootPlaceId={rootPlaceId}
            privateServerLinkCode={privateServerLinkCode}
            gameInstanceId={gameInstanceId}
            eventProperties={eventProperties}
            appsFlyerReferralProperties={appsFlyerReferralProperties}
            pageContext={pageContext}
            hasShownCompleteIarcRating={hasShownCompleteIarcRating}
          />
        );
        break;
      }

      // If policy is false, fall back to unplayable behavior
      fireEvent(counterEvents.Unplayable);

      primaryButton = (
        <UnplayableButton
          hideButtonText={hideButtonText}
          buttonClassName={buttonClassName}
          iconClassName={unplayableIconClassName}
        />
      );
      break;
    case PlayabilityStatus.ContextualPlayabilityRequireParentApproval:
      if (shouldShowVpcPlayButtonUpsells) {
        fireEvent(counterEvents.ActionNeeded);

        primaryButton = (
          <ExperienceApprovalActionNeededButton
            universeId={universeId}
            buttonClassName={buttonClassName}
            pageContext={pageContext}
          />
        );
        break;
      }

      fireEvent(counterEvents.Unplayable);

      primaryButton = (
        <UnplayableButton
          hideButtonText={hideButtonText}
          buttonClassName={buttonClassName}
          iconClassName={unplayableIconClassName}
        />
      );
      break;
    case PlayabilityStatus.UnplayableOtherReason:
    case PlayabilityStatus.GameUnapproved:
    case PlayabilityStatus.IncorrectConfiguration:
    case PlayabilityStatus.UniverseRootPlaceIsPrivate:
    case PlayabilityStatus.InsufficientPermissionFriendsOnly:
    case PlayabilityStatus.InsufficientPermissionGroupOnly:
    case PlayabilityStatus.InsufficientPermissionEditorsOnly:
    case PlayabilityStatus.InsufficientPermissionPlayTestersOnly:
    case PlayabilityStatus.DeviceRestricted:
    case PlayabilityStatus.UnderReview:
    case PlayabilityStatus.AccountRestricted:
    case PlayabilityStatus.TemporarilyUnavailable:
    case PlayabilityStatus.ComplianceBlocked:
    case PlayabilityStatus.ContextualPlayabilityRegionalCompliance:
    case PlayabilityStatus.ContextualPlayabilityAgeGated:
    case PlayabilityStatus.PlaceHasNoPublishedVersion:
    case PlayabilityStatus.ContextualPlayabilityUnrated:
    case PlayabilityStatus.ContextualPlayabilityGeneral:
    case PlayabilityStatus.ContextualPlayabilityAgeGatedByDescriptor:
    case PlayabilityStatus.ContextualPlayabilityExperienceBlockedParentalControls:
    case PlayabilityStatus.ContextualPlayabilityCoreGated:
    case PlayabilityStatus.ContextualPlayabilityPlaytestDisabled:
    case PlayabilityStatus.ContextualPlayabilityTrustedFriendRequired:
    default:
      fireEvent(counterEvents.Unplayable);

      primaryButton = (
        <UnplayableButton
          hideButtonText={hideButtonText}
          buttonClassName={buttonClassName}
          iconClassName={unplayableIconClassName}
        />
      );
      break;
  }

  return (
    <StackedPlayButtons
      primaryButton={primaryButton}
      secondaryButton={getSecondaryPlayButton(secondaryPlayButtonCases, playabilityStatus)}
      isPrimaryButtonLoading={isPrimaryButtonLoading}
    />
  );
};
