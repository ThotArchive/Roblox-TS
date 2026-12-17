import {
  TPlayabilityStatusWithUnplayableError,
  TPlayButtonActionTypes,
} from "../types/playButtonTypes";
import { PlayabilityStatus } from "./playabilityStatus";

// NOTE: This does not override the true event name since it is set in:
// Roblox.CoreScripts.WebApp/Roblox.CoreScripts.WebApp/js/core/services/playGames/playGameService.js
// Roblox.GameLaunch.WebApp/Roblox.GameLaunch.WebApp/js/gamePlayEvents.js
/**
 * The join attempt origin of a Play button click. The launcher logs it as the click's
 * `installPredictionAtClick` surface, so the magic Play button logs it for the clicks it routes to
 * WASM too.
 */
export const playButtonGamePlayIntentEventCtx = "PlayButton";

const eventStreamProperties = (
  placeId: string,
  eventProperties: Record<string, string | number | undefined>,
): {
  eventName: string;
  ctx: string;
  properties: Record<string, string | number | undefined> & { placeId: string };
  gamePlayIntentEventCtx: string;
} => ({
  eventName: "playGameClicked",
  ctx: "click",
  properties: {
    ...eventProperties,
    placeId,
  },
  gamePlayIntentEventCtx: playButtonGamePlayIntentEventCtx,
});

const playButtonErrorStatusTranslationMap: Record<TPlayabilityStatusWithUnplayableError, string> = {
  [PlayabilityStatus.UnplayableOtherReason]: "UnplayableError.UnplayableOther",
  [PlayabilityStatus.TemporarilyUnavailable]: "UnplayableError.TemporarilyUnavailable",
  [PlayabilityStatus.GameUnapproved]: "UnplayableError.GameUnapproved",
  [PlayabilityStatus.IncorrectConfiguration]: "UnplayableError.IncorrectConfiguration",
  [PlayabilityStatus.UniverseRootPlaceIsPrivate]: "UnplayableError.CreatorHasntMadeAvailable",
  [PlayabilityStatus.InsufficientPermissionFriendsOnly]:
    "UnplayableError.CreatorHasntMadeAvailable",
  [PlayabilityStatus.InsufficientPermissionGroupOnly]: "UnplayableError.CreatorHasntMadeAvailable",
  [PlayabilityStatus.InsufficientPermissionEditorsOnly]: "UnplayableError.UnplayableOther",
  [PlayabilityStatus.InsufficientPermissionPlayTestersOnly]: "UnplayableError.UnplayableOther",
  [PlayabilityStatus.DeviceRestricted]: "UnplayableError.DeviceRestrictedDefault",
  [PlayabilityStatus.FiatPurchaseDeviceRestricted]: "UnplayableError.FiatPurchaseDeviceRestricted",
  [PlayabilityStatus.UnderReview]: "UnplayableError.Moderated",
  [PlayabilityStatus.AccountRestricted]: "UnplayableError.AccountRestricted",
  [PlayabilityStatus.ComplianceBlocked]: "UnplayableError.ComplianceBlocked",
  [PlayabilityStatus.ContextualPlayabilityRegionalAvailability]:
    "UnplayableError.ContextualPlayabilityRegionalAvailability",
  [PlayabilityStatus.ContextualPlayabilityRegionalCompliance]:
    "UnplayableError.ContextualPlayabilityRegionalCompliance",
  [PlayabilityStatus.ContextualPlayabilityAgeRecommendationParentalControls]:
    "UnplayableError.ContextualPlayabilityAgeRecommendationParentalControls",
  [PlayabilityStatus.ContextualPlayabilityAgeGated]:
    "UnplayableError.ContextualPlayabilityAgeGated",
  [PlayabilityStatus.PlaceHasNoPublishedVersion]: "UnplayableError.CreatorHasntMadeAvailable",
  [PlayabilityStatus.ContextualPlayabilityUnrated]: "UnplayableError.ContextualPlayabilityUnrated",
  [PlayabilityStatus.ContextualPlayabilityGeneral]: "UnplayableError.UnplayableOther",
  [PlayabilityStatus.ContextualPlayabilityAgeGatedByDescriptor]:
    "UnplayableError.ContextualPlayabilityAgeGatedByDescriptor",
  [PlayabilityStatus.ContextualPlayabilityExperienceBlockedParentalControls]:
    "UnplayableError.ContextualPlayabilityExperienceBlockedParentalControls",
  [PlayabilityStatus.ContextualPlayabilityRequireParentApproval]:
    "UnplayableError.ContextualPlayabilityRequireParentApproval",
};

const playButtonTextTranslationMap = {
  Unlock: "PlayButtonText.Unlock",
  Unplayable: "PlayButtonText.Unavailable",
  Buy: "PlayButtonText.Buy",
  PlayDemo: "PlayButtonText.PlayDemo",
  PlayOnWeb: "PlayButtonText.PlayOnWeb",
  PlayOnWebBetaNotice: "PlayButtonText.PlayOnWebBetaNotice",
  Playtest: "PlayButtonText.Playtest",
};

const counterEvents = {
  ActionNeeded: "ActionNeededButtonShown",
  Unplayable: "UnplayableErrorShown",
  SeventeenPlusInPlayable: "ReachedSeventeenPlusCaseInPlayable",
  PlayButtonUpsellSelfUpdateSettingTriggered: "PlayButtonUpsellSelfUpdateSettingTriggered",
  PlayButtonUpsellAskYourParentTriggered: "PlayButtonUpsellAskYourParentTriggered",
  PlayButtonUpsellRestrictedUnplayableTriggered: "PlayButtonUpsellRestrictedUnplayableTriggered",
  PlayButtonUpsellAgeRestrictionVerificationTriggered:
    "PlayButtonUpsellAgeRestrictionVerificationTriggered",
  PlayButtonUpsellUnknownSettingOrAge: "PlayButtonUpsellUnknownSettingOrAge",
  PlayButtonUpsellMinimalMaturityRating: "PlayButtonUpsellMinimalMaturityRating",
  PlayButtonUpsellAgeNotInMapping: "PlayButtonUpsellAgeNotInMapping",
  PlayButtonUpsellParentalConsentError: "PlayButtonUpsellParentalConsentError",
  PlayButtonUpsellAgeRestrictionVerificationError:
    "PlayButtonUpsellAgeRestrictionVerificationError",
  PlayButtonUpsellUnknownRequirement: "PlayButtonUpsellUnknownRequirement",
  PlayButtonUpsellExperienceApprovalTriggered: "PlayButtonUpsellExperienceApprovalTriggered",
  PlayButtonUpsellExperienceApprovalError: "PlayButtonUpsellExperienceApprovalError",
  PreparePurchaseUrlError: "PreparePurchaseUrlError",
  PlayButtonShowIdentificationError: "PlayButtonShowIdentificationIssueCaught",
  PlayabilityStatusFetchInvalidUniverseId: "PlayabilityStatusFetchInvalidUniverseId",
  PlayabilityStatusFetchInvalidResponse: "PlayabilityStatusFetchInvalidResponse",
  PlayabilityStatusFetchFailed: "PlayabilityStatusFetchFailed",
  PlayableUxTreatmentMalformedData: "PlayableUxTreatmentMalformedData",
  PlayableUxTreatmentUnknownTreatment: "PlayableUxTreatmentUnknownTreatment",
  PlayableUxTreatmentPlayabilityStatusStillLoading:
    "PlayableUxTreatmentPlayabilityStatusStillLoading",
  MobileWebSignupLayerReadFailed: "MobileWebSignupLayerReadFailed",
  MobileWebSignupExposureLogFailed: "MobileWebSignupExposureLogFailed",
};

const avatarChatUpsellLayer = "Voice.AvatarChat.Upsell";
const avatarChatUpsellLayerU13 = "Voice.AvatarChat.U13Upsell";
const playButtonLayer = "Website.PlayButton";
// Must match the website's MobileWebSignupForWasmLayerName setting, which reads the same parameter
// to decide whether /CreateAccount serves the sign-up form or the download page.
const mobileWebSignupLayer = "Website.LandingPage";
const mobileWebSignupParameter = "IsDownloadPageHidden";
// Must match the website's LandingController: /CreateAccount only serves the mobile-web sign-up
// form to requests carrying a device-checked entry (this, or navigation's header Sign Up).
const mobileWebSignupEntryParameter = "signupEntry";
const mobileWebSignupEntryValue = "play";

const ageCheckUpsellFeatureName = "TriggerAgeCheckUpsellIncludingVPC";
const ageCheckUpsellNamespace = "core_content/CoreContent";

const ampNamespaces = {
  settingChange: "account_management/SettingsChange",
  accountManagement: "account_management/AccountManagement",
};

const unlockPlayIntentConstants = {
  eventName: "unlockPlayIntent",
  ageCheckUpsellName: "AgeCheckRequired",
  gameLaunchFallbackUpsellName: "GameLaunch",
  restrictedUnplayableUpsellName: "RestrictedUnplayableOptionNotFound",
  unverifiedSeventeenPlusUpsellName: "AgeVerificationUnverifiedSeventeenPlusUser",
  fiatPurchaseUpsellName: "FiatPurchase",
  reconfirmLaunchModalUpsellName: "ReconfirmLaunchModal",
  experienceApprovalUpsellName: "ExperienceApproval",
  updatePlaytestSettingsUpsellName: "UpdatePlaytestSettings",
  trustedFriendRequiredUpsellName: "TrustedFriendRequired",
};

const playButtonUpsellContexts = {
  gameJoinAgeCheckRequired: "gameJoinAgeCheckRequired",
  gameJoinContentMaturityLock: "gameJoinContentMaturityLock",
};

export const FeatureExperienceDetails = {
  PlayButtonMessageAgreeToNotice: "PlayButtonMessage.AgreeToNotice",
};

const defaultAfReferralProperties = {
  pid: "experiencestart_mobileweb",
  is_retargeting: "false",
};

export const demoPlayActionType: TPlayButtonActionTypes = "DemoPlayButtonClick";
export const playOnWebActionType: TPlayButtonActionTypes = "PlayOnWebButtonClick";
export const playGameClickedEventContext = "click";
export const wasmRedirectDialogClickEventContext = "wasmRedirectDialogClick";
// The magic Play button's install dialog, when the app doesn't start.
export const playOnWebFallbackDialogClickEventContext = "playOnWebFallbackDialogClick";

export default {
  playButtonErrorStatusTranslationMap,
  playButtonTextTranslationMap,
  eventStreamProperties,
  counterEvents,
  avatarChatUpsellLayer,
  avatarChatUpsellLayerU13,
  playButtonLayer,
  mobileWebSignupLayer,
  mobileWebSignupParameter,
  mobileWebSignupEntryParameter,
  mobileWebSignupEntryValue,
  unlockPlayIntentConstants,
  FeatureExperienceDetails,
  defaultAfReferralProperties,
  playButtonUpsellContexts,
  ageCheckUpsellFeatureName,
  ageCheckUpsellNamespace,
  ampNamespaces,
};
