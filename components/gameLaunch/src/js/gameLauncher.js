// Deprecated: new launch code goes in @rbx/www-common/game-launch. See ../../AGENTS.md.
import $ from "jquery";
import { uuidService } from "@rbx/core-scripts/legacy/core-utilities";
import AuthenticationChecker from "./authenticationChecker";
import { preemptiveStartTeamCreate } from "./gameLaunchHttpService";

// EventNames
const startClientAttemptedEvent = "startClientAttempted";
const startClientFailedEvent = "startClientFailed";
const startClientSucceededEvent = "startClientSucceeded";
const beginInstallEvent = "beginInstall";
const successfulInstallEvent = "successfulInstall";
const manualDownloadEvent = "manualDownload";

let resolveInit;

const gameLauncher = {
  // can be overriden by win10 roblox app appHybridClientInterface.js
  gameLaunchInterface: null,
  gameLaunchLogger: null,
  initialized: new Promise(resolve => {
    resolveInit = resolve;
  }),
};

function isJoinAttemptIdEnabled() {
  return gameLauncher.gameLaunchInterface?.isJoinAttemptIdEnabled;
}

function generateGameLaunchParams(originalParams, joinAttemptId, joinAttemptOrigin) {
  const params = {
    ...originalParams,
    joinAttemptId: joinAttemptId ?? uuidService.generateRandomUuid(),
  };

  if (joinAttemptOrigin) {
    params.joinAttemptOrigin = joinAttemptOrigin;
  }

  return params;
}

function setGameLaunchInterface(newInterface) {
  gameLauncher.gameLaunchInterface = newInterface;
  resolveInit();
}

function setGameLaunchLogger(newLogger) {
  gameLauncher.gameLaunchLogger = newLogger;
}

function editGameInStudio(
  placeId,
  universeId,
  allowUpload,
  isTeamCreateEnabled = false,
  enableTeamCreatePreemptiveStart = false,
  startTeamTest = false,
  instanceId = "",
  annotationId = "",
) {
  if (isTeamCreateEnabled && enableTeamCreatePreemptiveStart) {
    preemptiveStartTeamCreate(placeId);
  }
  gameLauncher.gameLaunchInterface.editGameInStudio(
    placeId,
    universeId,
    allowUpload,
    // Studio has an error if you attempt to start Team Test when Team Create is off
    isTeamCreateEnabled && startTeamTest,
    instanceId,
    annotationId,
  );
}

function openStudio() {
  gameLauncher.gameLaunchInterface.openStudio();
}

function tryAssetInStudio(assetId) {
  gameLauncher.gameLaunchInterface.tryAssetInStudio(assetId);
}

function openPluginInStudio(pluginId) {
  gameLauncher.gameLaunchInterface.openPluginInStudio(pluginId);
}

function joinMultiplayerGame(
  placeId,
  _isMembershipLevelOk,
  isPlayTogetherGame,
  joinAttemptId,
  joinAttemptOrigin,
  joinData,
  referredByPlayerId,
  isEarlyTesting,
  showedMaturityRating,
) {
  let params = {
    placeId,
    launchData: joinData?.launchData,
    eventId: joinData?.eventId,
    isPlayTogetherGame: isPlayTogetherGame === true,
    referredByPlayerId,
  };

  if (isEarlyTesting === true) {
    params.isEarlyTesting = "true";
  }
  if (showedMaturityRating === true) {
    params.showedMaturityRating = "true";
  }

  if (gameLauncher.gameLaunchInterface.isJoinAttemptIdEnabled) {
    params = generateGameLaunchParams(params, joinAttemptId, joinAttemptOrigin);
  }

  const deferred = AuthenticationChecker.restrictGuests(params).then(guestCheckedParams =>
    gameLauncher.gameLaunchInterface.joinMultiplayerGame(
      guestCheckedParams,
      joinData?.getPlayOnWeb,
      joinData?.offersDownload,
    ),
  );
  return deferred;
}

function followPlayerIntoGame(userId, joinAttemptId, joinAttemptOrigin) {
  let params = { userId };

  if (gameLauncher.gameLaunchInterface.isJoinAttemptIdEnabled) {
    params = generateGameLaunchParams(params, joinAttemptId, joinAttemptOrigin);
  }

  const deferred = AuthenticationChecker.restrictGuests(params).then(
    gameLauncher.gameLaunchInterface.followPlayerIntoGame,
  );
  return deferred;
}

function joinGameInstance(
  placeId,
  gameId,
  _isMembershipLevelOk,
  isPlayTogetherGame,
  joinAttemptId,
  joinAttemptOrigin,
  referredByPlayerId,
  getPlayOnWeb,
  offersDownload,
) {
  let params = {
    placeId,
    gameId,
    isPlayTogetherGame: isPlayTogetherGame === true,
    referredByPlayerId,
  };

  if (gameLauncher.gameLaunchInterface.isJoinAttemptIdEnabled) {
    params = generateGameLaunchParams(params, joinAttemptId, joinAttemptOrigin);
  }

  const deferred = AuthenticationChecker.restrictGuests(params).then(guestCheckedParams =>
    gameLauncher.gameLaunchInterface.joinGameInstance(
      guestCheckedParams,
      getPlayOnWeb,
      offersDownload,
    ),
  );
  return deferred;
}

async function joinPrivateGame(
  placeId,
  accessCode,
  linkCode,
  joinAttemptId,
  joinAttemptOrigin,
  getPlayOnWeb,
  offersDownload,
) {
  await gameLauncher.initialized;
  let params = {
    placeId,
    accessCode,
    linkCode,
  };

  if (gameLauncher.gameLaunchInterface.isJoinAttemptIdEnabled) {
    params = generateGameLaunchParams(params, joinAttemptId, joinAttemptOrigin);
  }

  const deferred = gameLauncher.gameLaunchInterface.joinPrivateGame(
    params,
    getPlayOnWeb,
    offersDownload,
  );
  return deferred;
}

function playTogetherGame(placeId, conversationId, joinAttemptId, joinAttemptOrigin) {
  let params = { placeId, conversationId };

  if (gameLauncher.gameLaunchInterface.isJoinAttemptIdEnabled) {
    params = generateGameLaunchParams(params, joinAttemptId, joinAttemptOrigin);
  }

  const deferred = AuthenticationChecker.restrictGuests(params).then(
    gameLauncher.gameLaunchInterface.playTogetherGame,
  );
  return deferred;
}

// jQuery plugin for binding game launch buttons.  Finds any protocol handler game launch buttons in the current jQuery object and binds them.
// eg: $("#ajaxUpdatedContainer").bindGameLaunch();
$.fn.bindGameLaunch = function bindGameLaunch() {
  // TODO: old, migrated code
  // eslint-disable-next-line prefer-arrow-callback
  this.find(".VisitButtonPlayGLI").click(function () {
    // TODO: old, migrated code
    // eslint-disable-next-line no-invalid-this
    const el = $(this);
    const placeId = el.attr("placeid");
    const isMembershipLevelOk = el.data("is-membership-level-ok");
    joinMultiplayerGame(placeId, isMembershipLevelOk);
  });

  // TODO: old, migrated code
  // eslint-disable-next-line prefer-arrow-callback
  this.find(".VisitButtonEditGLI").click(function () {
    // TODO: old, migrated code
    // eslint-disable-next-line no-invalid-this
    const el = $(this);
    const placeId = el.attr("placeid");
    const universeId = el.data("universeid");
    const allowUpload = !!el.data("allowupload");
    editGameInStudio(placeId, universeId, allowUpload);
  });

  return this;
};

$(document).ready(() => {
  // ---------- VisitButtons bindings: --------------
  $("body").bindGameLaunch();
});

Object.assign(gameLauncher, {
  // implementations of objects, set by implementers at page load
  authenticationChecker: AuthenticationChecker,

  // Functions
  joinMultiplayerGame,
  openStudio,
  openPluginInStudio,
  editGameInStudio,
  followPlayerIntoGame,
  joinGameInstance,
  joinPrivateGame,
  playTogetherGame,
  setGameLaunchInterface,
  setGameLaunchLogger,
  tryAssetInStudio,
  isJoinAttemptIdEnabled,

  // EventNames
  startClientAttemptedEvent,
  startClientFailedEvent,
  startClientSucceededEvent,
  beginInstallEvent,
  successfulInstallEvent,
  manualDownloadEvent,
});

export default gameLauncher;
