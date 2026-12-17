import { isAuthenticated, userId } from "@rbx/core-scripts/meta/user";
import { getBrowserTrackerId } from "@rbx/www-common/browser-tracker";
import { trackDotnetAppShellCounter } from "@rbx/www-common/observability/app-shell/dotnet";
import type {
  GameLaunchEvent,
  GameLaunchEventName,
  GameLaunchHost,
  LaunchDialogParams,
} from "@rbx/www-common/game-launch";
import { registerInstallStatusTelemetry } from "@rbx/www-common/install-status";

// ProtocolHandlerClientInterface fields; the flags come from data-* attributes, so they're unchecked.
export type ClientInterfaceState = {
  isInstalling: boolean;
  robloxLocale: string;
  gameLocale: string;
  isDuarAutoOptInEnabled: unknown;
  isDuarOptOutDisabled: unknown;
};

export type SharedGameLauncherDeps = {
  state: ClientInterfaceState;
  getPlaceLauncherBaseUrl: () => string;
  triggerEvent: (name: GameLaunchEventName, event: GameLaunchEvent) => void;
  logToConsole: (message: string) => void;
  showDialog: (params: LaunchDialogParams, launch: () => Promise<void>) => void;
  closeDialog: () => void;
  showLaunchFailureDialog: () => void;
  openProtocolUrl: (url: string) => void;
};

const createHost = ({
  state,
  getPlaceLauncherBaseUrl,
  triggerEvent,
  logToConsole,
  showDialog,
  closeDialog,
  showLaunchFailureDialog,
  openProtocolUrl,
}: SharedGameLauncherDeps): GameLaunchHost => ({
  getConfig: () => ({
    placeLauncherUrl: getPlaceLauncherBaseUrl(),
    robloxLocale: state.robloxLocale,
    gameLocale: state.gameLocale,
    isDuarAutoOptInEnabled: Boolean(state.isDuarAutoOptInEnabled),
    isDuarOptOutDisabled: Boolean(state.isDuarOptOutDisabled),
  }),
  getBrowserTrackerId,
  isAuthenticated,
  getUserId: userId,
  onEvent: (name, event) => {
    if (name === "startClientAttempted") {
      trackDotnetAppShellCounter("GameLaunch", { outcome: "attempted" });
    }
    triggerEvent(name, event);
  },
  // One flag shared with the legacy install dialog and download flows.
  installState: {
    get: () => state.isInstalling,
    set: isInstalling => {
      // eslint-disable-next-line no-param-reassign -- state is the legacy ProtocolHandlerClientInterface
      state.isInstalling = isInstalling;
    },
  },
  onLaunchStarted: showDialog,
  onLaunchSucceeded: () => {
    trackDotnetAppShellCounter("GameLaunch", { outcome: "succeeded" });
    closeDialog();
  },
  onLaunchFailed: error => {
    trackDotnetAppShellCounter("GameLaunch", { outcome: "failed" });
    console.error(error);
    showLaunchFailureDialog();
  },
  openProtocolUrl: url => {
    logToConsole(`launchProtocolUrl: ${JSON.stringify({ url })}`);
    openProtocolUrl(url);
  },
});

export const createSharedGameLauncherHost = (deps: SharedGameLauncherDeps): GameLaunchHost => {
  // The launch observer in this bundle reports through it. Registering never throws.
  registerInstallStatusTelemetry("dotnet");
  return createHost(deps);
};
