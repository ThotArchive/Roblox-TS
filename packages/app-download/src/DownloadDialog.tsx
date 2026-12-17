import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { TranslateFunction } from "@rbx/core-scripts/react";
import { isMac } from "@rbx/core-scripts/meta/device";
import { getAbsoluteUrl } from "@rbx/core-scripts/endpoints";
import { AppIcon } from "@rbx/branding-assets";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "@rbx/foundation-ui";
import {
  clientStatusAttempts,
  clientStatusRetryDelayMs,
  getClientStatus,
  type GetPlayOnWeb,
} from "@rbx/www-common/game-launch";
import {
  canWatchLaunchDialogStatus,
  type LaunchDialogStatus,
  reportFallbackDialogAction,
  watchLaunchDialogStatus,
} from "@rbx/www-common/install-status";
import { mergeTranslators, useTranslations } from "@rbx/www-common/i18n";
import { downloadDialogNamespaces } from "./constants";
import MobileAppQrPanel from "./MobileAppQrPanel";
import { resolveAppDownload } from "./resolveAppDownload";
import { sendPrimaryAppDownloadClickEvent } from "./appDownloadService";
// AppIcon's classes; .NET gets them from the core-ui style guide, Next.js doesn't load it.
import "@rbx/branding-assets/css/app_icons.css";
import "./InstallDialog.css";
import "./DownloadDialog.css";

// TODO: could we do something better here? Not sure if this is consistent across translations.
const splitAtPeriod = (text: string) => {
  const index = text.indexOf(".");
  return index >= 0 ? (
    <React.Fragment>
      <span>{text.substring(0, index + 1)}</span>
      <span>{text.substring(index + 1)}</span>
    </React.Fragment>
  ) : (
    text
  );
};

const LINK_START_MARKER = "\x01LINK_START\x01";
const LINK_END_MARKER = "\x01LINK_END\x01";
const linkMarkerPattern = new RegExp(`${LINK_START_MARKER}|${LINK_END_MARKER}`);

/**
 * The merged `translate` over `downloadDialogNamespaces`, read from the nearest `use-intl` provider.
 * Later namespaces win, like the gameLaunch component's legacy merged map.
 */
const useDownloadDialogTranslate = (): TranslateFunction => {
  const [guestMode, visitGame, controls, experienceDetails, downloadLanding] =
    downloadDialogNamespaces;
  const tGuestMode = useTranslations(guestMode);
  const tVisitGame = useTranslations(visitGame);
  const tControls = useTranslations(controls);
  const tExperienceDetails = useTranslations(experienceDetails);
  const tDownloadLanding = useTranslations(downloadLanding);

  return useMemo(
    () =>
      mergeTranslators([tDownloadLanding, tExperienceDetails, tControls, tVisitGame, tGuestMode]),
    [tDownloadLanding, tExperienceDetails, tControls, tVisitGame, tGuestMode],
  );
};

// Thrown while the client is still Unknown, so react-query's retry drives the polling.
const clientNotStarted = new Error("client not started");

// One query per open dialog, so each open polls again (v4's cacheTime: 0, without v4-only options).
let dialogInstances = 0;

/**
 * Closes the dialog once the client reports anything but Unknown, since the game is starting.
 * Loading ends after the last read. A launch the shared launcher observes reports its status
 * here, read only after its client-status reset, so the dialog sends no requests of its own.
 * Any other launch (Studio, a deep link, .NET's own paths) polls as before, using only
 * react-query API that is the same in v4 and v5.
 */
const useCloseWhenClientStarts = (unmount: () => void): boolean => {
  const [instance] = useState(() => {
    dialogInstances += 1;
    return dialogInstances;
  });
  const unmountRef = useRef(unmount);
  unmountRef.current = unmount;
  // `instance` names this dialog to the observer, which keeps it across a strict-mode remount.
  const [isObserved, setIsObserved] = useState(() => canWatchLaunchDialogStatus(instance));
  const [launchStatus, setLaunchStatus] = useState<LaunchDialogStatus>("loading");

  useEffect(() => {
    if (!isObserved) {
      return undefined;
    }
    const stopWatching = watchLaunchDialogStatus(status => {
      setLaunchStatus(status);
      if (status === "started") {
        unmountRef.current();
      }
    }, instance);
    if (stopWatching == null) {
      setIsObserved(false);
      return undefined;
    }
    return stopWatching;
  }, [isObserved, instance]);

  const { data, isError } = useQuery({
    queryKey: ["client-status", instance],
    queryFn: async () => {
      const status = await getClientStatus().getOrThrow();
      if (status === "Unknown") {
        throw clientNotStarted;
      }
      unmount();
      return true;
    },
    retry: clientStatusAttempts - 1,
    retryDelay: clientStatusRetryDelayMs,
    enabled: !isObserved,
  });

  return isObserved ? launchStatus === "loading" : data === undefined && !isError;
};

const WasmLinkDialog = ({
  closeLabel,
  title,
  description,
  button,
  unmount,
}: {
  closeLabel: string;
  title: string;
  description?: string;
  button: React.ReactNode;
  unmount: () => void;
}) => (
  <Dialog
    hasCloseAffordance
    closeLabel={closeLabel}
    isModal
    open
    size="Medium"
    onOpenChange={unmount}
  >
    <DialogContent className="download-dialog">
      <DialogBody className="flex flex-col items-center gap-xlarge">
        <AppIcon className="size-1600" />
        <DialogTitle className="text-heading-small padding-x-xxlarge padding-y-none text-align-x-center">
          {title}
        </DialogTitle>
        {description && <p className="text-body-medium text-align-x-center">{description}</p>}
      </DialogBody>
      <DialogFooter className="flex">{button}</DialogFooter>
    </DialogContent>
  </Dialog>
);

/**
 * The install dialog shown when a launch finds no client: download, then install steps and the
 * mobile QR code. With `getPlayOnWeb` and `offersDownload` (the magic Play button), it loads as
 * usual and then offers Play on Web and Download. With `getPlayOnWeb` alone (a WASM link), it
 * checks for the client and then offers Play on Web alone. Needs a `use-intl` provider with
 * `downloadDialogNamespaces`.
 */
const DownloadDialog = ({
  download,
  launchGame,
  getPlayOnWeb,
  offersDownload = false,
  unmount,
}: {
  download: () => Promise<void>;
  launchGame?: () => Promise<void>;
  getPlayOnWeb?: GetPlayOnWeb;
  /** With `getPlayOnWeb`, offer Play on Web and Download rather than Play on Web alone. */
  offersDownload?: boolean;
  unmount: () => void;
}) => {
  const [downloaded, setDownloaded] = useState(false);
  const translate = useDownloadDialogTranslate();
  const isLoading = useCloseWhenClientStarts(unmount);

  const startDownload = async () => {
    try {
      const resolvedDownload = resolveAppDownload();
      if (resolvedDownload) {
        sendPrimaryAppDownloadClickEvent(resolvedDownload.link.name);
      }
    } catch {
      // ignore
    }
    setDownloaded(true);
    await download();
  };

  if (!downloaded) {
    // Read once loading ends, at the dialog's last read.
    const fallbackPlayOnWeb = !isLoading && offersDownload ? getPlayOnWeb?.() : undefined;
    if (fallbackPlayOnWeb) {
      return (
        <WasmLinkDialog
          closeLabel={translate("Action.Close")}
          title={translate(
            "PlayOnWebModal.Label.RobloxDidNotOpen",
            undefined,
            "Roblox didn't open?",
          )}
          description={translate(
            "PlayOnWebModal.Label.PlayInBrowserInstead",
            undefined,
            "You can play this game in your browser instead.",
          )}
          button={
            <div className="flex flex-col gap-medium grow">
              <Button
                variant="Emphasis"
                size="Medium"
                onClick={() => {
                  reportFallbackDialogAction("playInBrowser");
                  // A click in the dialog is a new user activation, so the tab can open.
                  fallbackPlayOnWeb();
                  unmount();
                }}
              >
                {translate("PlayButtonText.PlayOnWeb")}
              </Button>
              <Button
                variant="Standard"
                size="Medium"
                // eslint-disable-next-line @typescript-eslint/no-misused-promises
                onClick={async () => {
                  reportFallbackDialogAction("download");
                  await startDownload();
                }}
              >
                {translate("Title.DownloadPage")}
              </Button>
            </div>
          }
          unmount={() => {
            reportFallbackDialogAction("closed");
            unmount();
          }}
        />
      );
    }

    if (getPlayOnWeb && !offersDownload) {
      const closeLabel = translate("Action.Close");
      if (isLoading) {
        return (
          <WasmLinkDialog
            closeLabel={closeLabel}
            title={translate(
              "PlayOnWebModal.Label.CheckingForRoblox",
              undefined,
              "Checking for Roblox...",
            )}
            button={<Button variant="Emphasis" size="Medium" className="grow" isLoading />}
            unmount={unmount}
          />
        );
      }

      const playOnWeb = getPlayOnWeb();
      if (playOnWeb) {
        return (
          <WasmLinkDialog
            closeLabel={closeLabel}
            title={translate(
              "PlayOnWebModal.Label.RobloxDidNotOpen",
              undefined,
              "Roblox didn't open?",
            )}
            description={translate(
              "PlayOnWebModal.Label.PlayInBrowserInstead",
              undefined,
              "You can play this game in your browser instead.",
            )}
            button={
              <Button
                variant="Emphasis"
                size="Medium"
                className="grow"
                onClick={() => {
                  playOnWeb();
                  unmount();
                }}
              >
                {translate("PlayButtonText.PlayOnWeb")}
              </Button>
            }
            unmount={unmount}
          />
        );
      }

      return (
        <WasmLinkDialog
          closeLabel={closeLabel}
          title={translate("Label.RobloxExciteToDownload")}
          button={
            <Button
              variant="Emphasis"
              size="Medium"
              className="grow"
              // eslint-disable-next-line @typescript-eslint/no-misused-promises
              onClick={startDownload}
            >
              {translate("PlayOnWebModal.Action.Get", undefined, "Get")}
            </Button>
          }
          unmount={unmount}
        />
      );
    }

    const title = translate(
      isLoading ? "Label.RobloxLoadingToPlay" : "Label.RobloxExciteToDownload",
    );
    return (
      <Dialog
        hasCloseAffordance
        closeLabel={translate("Action.Close")}
        isModal
        open
        size="Medium"
        onOpenChange={unmount}
      >
        <DialogContent className="download-dialog">
          <DialogBody className="flex flex-col items-center gap-xlarge">
            <AppIcon className="size-1600" />
            <DialogTitle
              className="text-heading-small padding-x-xxlarge padding-y-none text-align-x-center flex flex-col"
              aria-hidden
            >
              {isLoading ? splitAtPeriod(title) : title}
            </DialogTitle>
          </DialogBody>
          <DialogFooter className="flex">
            {isLoading ? (
              <Button variant="Emphasis" size="Medium" className="grow" isLoading />
            ) : (
              <Button
                variant="Emphasis"
                size="Medium"
                className="grow"
                // eslint-disable-next-line @typescript-eslint/no-misused-promises
                onClick={startDownload}
              >
                {translate("Title.DownloadPage")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const macOs = isMac();
  const firstInstruction = macOs
    ? "Response.Dialog.MacFirstInstruction"
    : "Response.Dialog.WindowsFirstInstruction";
  const retryDownload = macOs
    ? getAbsoluteUrl("/download/client?os=mac")
    : getAbsoluteUrl("/download/client?os=win");

  return (
    <Dialog
      hasCloseAffordance
      closeLabel={translate("Action.Close")}
      isModal
      open
      size="Large"
      onOpenChange={unmount}
    >
      <DialogContent className="install-dialog">
        <DialogBody className="content-default">
          <div className="flex flex-col gap-xlarge padding-xlarge">
            <div className="flex flex-col gap-xsmall">
              <DialogTitle className="text-heading-medium content-emphasis padding-none">
                {translate("Heading.DownloadConfirmation")}
              </DialogTitle>
              <p
                className="text-body-large"
                // TODO: we need a better translation system
                // TODO: we should not be interpolating translated strings here
                // eslint-disable-next-line react/no-danger
                dangerouslySetInnerHTML={{
                  __html: `${translate("Label.FollowInstallSteps")} ${translate(
                    "Label.RetryDownload",
                    {
                      startLink: `<a href="${retryDownload}" class="download-link-underline">`,
                      endLink: "</a>",
                    },
                  )}`,
                }}
              />
            </div>
            <div /> {/* Empty div to double gap (design wants super large gap) */}
            <div className="flex gap-xxlarge">
              <section className="flex flex-col fill basis-0 gap-large">
                <h3 className="text-title-large content-emphasis padding-none">
                  {translate("Heading.InstallInstructions")}
                </h3>
                <ol className="download-instructions-list flex flex-col gap-xlarge margin-none padding-left-large text-body-medium">
                  <li
                    className="padding-left-medium"
                    // TODO: we need a better translation system
                    // eslint-disable-next-line react/no-danger
                    dangerouslySetInnerHTML={{
                      __html: translate(firstInstruction, {
                        startBold: "<b>",
                        endBold: "</b>",
                      }),
                    }}
                  />
                  <li
                    className="padding-left-medium"
                    // TODO: we need a better translation system
                    // eslint-disable-next-line react/no-danger
                    dangerouslySetInnerHTML={{
                      __html: translate("Response.Dialog.SecondInstruction", {
                        startBold: "<b>",
                        endBold: "</b>",
                      }),
                    }}
                  />
                  <li className="padding-left-medium">
                    {translate("Response.Dialog.ThirdInstruction")}
                  </li>
                  <li className="padding-left-medium">
                    {(() => {
                      const text = translate("Response.Dialog.FourthInstruction", {
                        startLink: LINK_START_MARKER,
                        endLink: LINK_END_MARKER,
                      });
                      const parts = text.split(linkMarkerPattern);
                      if (parts.length < 3) {
                        return text;
                      }
                      const [before, linkText, after] = parts;
                      return (
                        <React.Fragment>
                          {before}
                          <button
                            type="button"
                            className="download-link-underline"
                            // eslint-disable-next-line @typescript-eslint/no-misused-promises
                            onClick={() => launchGame?.()}
                          >
                            {linkText}
                          </button>
                          {after}
                        </React.Fragment>
                      );
                    })()}
                  </li>
                </ol>
              </section>
              <div /> {/* Empty div to double gap (design wants super large gap) */}
              <div className="stroke-standard stroke-default" />
              <div /> {/* Empty div to double gap (design wants super large gap) */}
              <section className="flex flex-col fill basis-0 gap-xxlarge">
                <MobileAppQrPanel translate={translate} />
              </section>
            </div>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

export default DownloadDialog;
