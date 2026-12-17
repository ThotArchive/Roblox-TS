import { Suspense, useEffect, useState } from "react";
import classNames from "classnames";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import environmentUrls from "@rbx/environment-urls";
import { getAbsoluteUrl } from "@rbx/core-scripts/endpoints";
import { useTranslations } from "@rbx/www-common/i18n";
import { AuthenticatedUser } from "@rbx/core-scripts/meta/user";
import { eventData } from "@rbx/core-scripts/meta/event";
import { sendEventWithTarget, targetTypes } from "@rbx/core-scripts/event-stream";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogTitle,
  Icon,
  IconButton,
  StatusIndicator,
  TIconProps,
} from "@rbx/foundation-ui";
import { assetUrl } from "@rbx/www-common/asset";
import VerifiedBadgeIcon from "@rbx/www-common/components/verified-badge";
import EntrypointExposure from "@rbx/community-telemetry/EntrypointExposure";
import { getNavCapability, type InboxNameRead, useNavCapability } from "../util/navCapabilities";
import { useMyLibraryNavEnabled } from "../util/myLibraryNav";
import { useNavLocation } from "../util/navLocation";
import { useNavHref } from "../util/navHref";
import { useNavServerHints } from "../util/navServerHints";
import { useCachedInboxName, useLogInboxNameExposure } from "./useIsInboxName";
import {
  StateLayer,
  blackbirdPathRegex,
  iconContainer,
  interactable,
  navItemClasses,
} from "./navItemStyles";
import giftsplosion from "../images/giftsplosion.webp";

const useNotPlusSubscriber = () => false;
const useDisplayName = (user: AuthenticatedUser) => user.displayName ?? "";
const useVerifiedBadge = (user: AuthenticatedUser) => user.hasVerifiedBadge;
const useNoCommunitiesTelemetry = (): { onExpose: () => void; onClick: () => void } | undefined =>
  undefined;

const useCount = (queryKey: QueryKey, getCount: (() => Promise<number>) | undefined) =>
  useQuery({
    queryKey,
    queryFn: () => getCount?.() ?? Promise.resolve(0),
    enabled: getCount != null,
    staleTime: Infinity,
  }).data;

const useRealTimeInvalidation = (event: string, key: string) => {
  const queryClient = useQueryClient();
  useEffect(() => {
    const subscribe = getNavCapability("subscribeRealTime");
    return subscribe?.(event, () => queryClient.invalidateQueries({ queryKey: [key] }));
  }, [event, key, queryClient]);
};

const useNoAccountSwitcher = (): [boolean, boolean] => [false, false];

const ProfileNavItem = ({
  id,
  displayName,
  userName,
  hasVerifiedBadge,
  verifiedBadgeLabel,
  isPlusSubscriber,
}: {
  id: number;
  displayName: string;
  userName: string | null;
  hasVerifiedBadge: boolean;
  verifiedBadgeLabel: string;
  isPlusSubscriber: boolean;
}) => {
  const tAlerts = useTranslations("Common.AlertsAndOptions");
  const AvatarHeadshot = useNavCapability("AvatarHeadshot");
  const UncheckedBadge = useNavCapability("UncheckedBadge");
  const showUncheckedBadge = useNavCapability("shouldShowUncheckedBadge")?.() ?? false;
  const useIsAccountSwitcherAvailableForBrowser =
    useNavCapability("useIsAccountSwitcherAvailableForBrowser") ?? useNoAccountSwitcher;
  const [isAccountSwitchingEnabled] = useIsAccountSwitcherAvailableForBrowser();

  return (
    <li className="flex justify-between items-center gap-medium padding-bottom-xsmall">
      <a
        href="/users/profile"
        className="flex items-center gap-medium min-width-0 focus-visible:outline-focus radius-small"
      >
        {AvatarHeadshot ? (
          <span className="radius-circle clip size-1800 grow-0 shrink-0 basis-auto">
            <AvatarHeadshot
              userId={id}
              altName={displayName}
              containerClass="!size-1800 grow-0 shrink-0 basis-auto radius-circle clip"
            />
          </span>
        ) : null}
        <div className="flex flex-col justify-center gap-xsmall min-width-0">
          <span className="flex flex-col min-width-0">
            <span className="flex gap-xsmall items-center">
              <span className="content-emphasis text-title-medium text-truncate-end text-no-wrap">
                {displayName}
              </span>
              {hasVerifiedBadge ? (
                <VerifiedBadgeIcon size="Small" titleText={verifiedBadgeLabel} />
              ) : null}
              {isPlusSubscriber ? <Icon name="icon-regular-roblox-plus" size="Small" /> : null}
            </span>
            <span className="content-default text-body-medium text-truncate-end text-no-wrap">
              {userName == null ? "" : `@${userName}`}
            </span>
          </span>
          {showUncheckedBadge && UncheckedBadge ? <UncheckedBadge /> : null}
        </div>
      </a>
      {isAccountSwitchingEnabled && (
        <IconButton
          ariaLabel={tAlerts("Label.sSwitchAccount")}
          icon="icon-regular-chevron-small-down"
          size="Medium"
          variant="Utility"
          isCircular
          onClick={() => getNavCapability("openAccountSwitcher")?.()}
          className="grow-0 shrink-0 basis-auto" // TODO: these class names can be removed once @rbx/foundation-ui is updated
        />
      )}
    </li>
  );
};

const NavItem = ({
  path,
  isCurrentPath,
  icon,
  text,
  notification,
  onExpose,
  onActivate,
}: {
  path: `/${string}` | URL;
  isCurrentPath: boolean;
  icon: TIconProps["name"];
  text: string;
  notification?: string;
  onExpose?: () => void;
  onActivate?: () => void;
}) => {
  const toNavHref = useNavHref();
  const href = toNavHref(path instanceof URL ? path.href : getAbsoluteUrl(path));
  const anchor = (
    <a
      href={href}
      className={classNames(navItemClasses, interactable, isCurrentPath && "bg-shift-200")}
      onClick={onActivate}
    >
      <StateLayer />
      <span className={iconContainer}>
        <Icon name={icon} size="Large" />
      </span>
      <span className="min-width-0 text-truncate-end text-no-wrap">{text}</span>
      {notification && (
        <span className="fill basis-auto padding-x-small flex justify-end items-center">
          <StatusIndicator value={notification} variant="Numeric" />
        </span>
      )}
    </a>
  );
  return (
    <li key={href}>
      {onExpose ? <EntrypointExposure onExposure={onExpose}>{anchor}</EntrypointExposure> : anchor}
    </li>
  );
};

type MessagesNavItemProps = { currentPath: string; notification?: string };
type InboxNameExposureProps = { isDrawerOpen: boolean; isMessagesPage: boolean };

const messagesPathRegex = /^\/([a-z]{2}\/)?my\/messages(\/|$)/;

const MessagesNavLink = ({
  isInboxName,
  currentPath,
  notification,
}: MessagesNavItemProps & { isInboxName: boolean }) => {
  const t = useTranslations("CommonUI.Features");
  return (
    <NavItem
      path="/my/messages/#!/inbox"
      isCurrentPath={messagesPathRegex.test(currentPath)}
      icon={isInboxName ? "icon-regular-envelope" : "icon-regular-speech-bubble-align-center"}
      text={isInboxName ? t("Label.Inbox") : t("Label.sMessages")}
      notification={notification}
    />
  );
};

const StreamedMessagesNavLink = ({
  inboxNameStream,
  useStreamedValue,
  exposure,
  ...props
}: MessagesNavItemProps & {
  inboxNameStream: Promise<InboxNameRead>;
  useStreamedValue: <T>(promise: Promise<T>) => T;
  exposure: InboxNameExposureProps;
}) => {
  const read = useStreamedValue(inboxNameStream);
  useLogInboxNameExposure(read, exposure);
  return <MessagesNavLink isInboxName={read.ok && read.isInboxName} {...props} />;
};

const CachedMessagesNavLink = ({
  userId,
  exposure,
  ...props
}: MessagesNavItemProps & {
  userId: number;
  exposure: InboxNameExposureProps;
}) => {
  const { isInboxName, read } = useCachedInboxName(userId);
  useLogInboxNameExposure(read, exposure);
  return <MessagesNavLink isInboxName={isInboxName} {...props} />;
};

const MessagesNavItem = ({
  userId,
  isDrawerOpen,
  ...props
}: MessagesNavItemProps & { userId: number; isDrawerOpen: boolean }) => {
  const { inboxNameStream } = useNavServerHints();
  const useStreamedValue = useNavCapability("useStreamedValue");
  const exposure = { isDrawerOpen, isMessagesPage: messagesPathRegex.test(props.currentPath) };
  if (inboxNameStream == null || useStreamedValue == null) {
    return <CachedMessagesNavLink userId={userId} exposure={exposure} {...props} />;
  }
  return (
    <Suspense fallback={<MessagesNavLink isInboxName={false} {...props} />}>
      <StreamedMessagesNavLink
        inboxNameStream={inboxNameStream}
        useStreamedValue={useStreamedValue}
        exposure={exposure}
        {...props}
      />
    </Suspense>
  );
};

const CommunitiesNavItem = ({ currentPath }: { currentPath: string }) => {
  const t = useTranslations("CommonUI.Features");
  const telemetry = (
    useNavCapability("useCommunitiesEntrypointTelemetry") ?? useNoCommunitiesTelemetry
  )();
  // Don't count the entry point when already inside communities.
  const isCurrentPath = /^\/([a-z]{2}\/)?communities(\/|$)/.test(currentPath);
  return (
    <NavItem
      path="/communities"
      isCurrentPath={isCurrentPath}
      icon="icon-regular-three-people"
      text={t("Label.sGroups")}
      onExpose={isCurrentPath ? undefined : telemetry?.onExpose}
      onActivate={isCurrentPath ? undefined : telemetry?.onClick}
    />
  );
};

const MyLibraryNavItem = ({ id, currentPath }: { id: number; currentPath: string }) => {
  const t = useTranslations("CommonUI.Features");
  const isEnabled = useMyLibraryNavEnabled(id);
  if (!isEnabled) {
    return null;
  }
  const ownFavoritesPath = new RegExp(`^\\/([a-z]{2}\\/)?users\\/${id}\\/favorites(\\/|$)`);
  return (
    <NavItem
      path={`/users/${id}/favorites`}
      isCurrentPath={ownFavoritesPath.test(currentPath)}
      icon="icon-regular-bookmark"
      text={t("Label.MyLibrary")}
    />
  );
};

const ShopNavItem = () => {
  const tFeatures = useTranslations("CommonUI.Features");
  const tShop = useTranslations("Feature.ShopDialog");
  const [shopDialogOpen, setShopDialogOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        className={classNames("bg-none width-full stroke-none", navItemClasses, interactable)}
        onClick={() => {
          setShopDialogOpen(!shopDialogOpen);
        }}
      >
        <StateLayer />
        <span className={iconContainer}>
          <Icon name="icon-regular-building-store" size="Large" />
        </span>
        <span>{tFeatures("Label.OfficialStore")}</span>
      </button>
      <Dialog
        open={shopDialogOpen}
        size="Medium"
        isModal
        hasCloseAffordance
        closeLabel={tFeatures("Action.Close")}
        onOpenChange={() => {
          setShopDialogOpen(false);
        }}
      >
        <DialogContent className="left-nav-shop-dialog">
          <DialogBody>
            <DialogTitle className="content-emphasis">{tShop("Heading.LeavingRoblox")}</DialogTitle>
            <p className="content-default">{tShop("Description.RetailWebsiteRedirect")}</p>
            <p className="content-default">{tShop("Description.PurchaseAgeWarning")}</p>
          </DialogBody>
          <DialogFooter className="flex gap-medium justify-end">
            <Button
              variant="Standard"
              onClick={() => {
                setShopDialogOpen(false);
              }}
            >
              {tShop("Action.Cancel")}
            </Button>
            <Button
              as="a"
              variant="Emphasis"
              href={decodeURIComponent(environmentUrls.amazonWebStoreLink)}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                setShopDialogOpen(false);
                sendEventWithTarget("clickContinueToAmazonStore", "click", {}, targetTypes.WWW);
              }}
            >
              {tShop("Action.Continue")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
};

const BlackbirdNavItem = ({ currentPath }: { currentPath: string }) => {
  const t = useTranslations("Feature.RobloxSubscription");

  return (
    <NavItem
      path="/plus"
      isCurrentPath={blackbirdPathRegex.test(currentPath)}
      icon="icon-regular-roblox-plus"
      text={t("Label.Blackbird")}
    />
  );
};

export const EventNavItem = () => {
  const { purple: url } = eventData() ?? {};
  if (!url) {
    return null;
  }
  return (
    <li key={url}>
      <a href={url} className="flex">
        <img src={assetUrl(giftsplosion)} alt="Giftsplosion" className="width-full radius-medium" />
      </a>
    </li>
  );
};

const plusAbbreviate = (num: number, limit: number) => (num > limit ? `${limit}+` : num.toString());

export default function LeftNavigation({
  user,
  isDrawerOpen = false,
}: {
  user: AuthenticatedUser;
  isDrawerOpen?: boolean;
}) {
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const id = user.id!;
  const liveNameForDisplay = (useNavCapability("useLiveUserNameForDisplay") ?? useDisplayName)(
    user,
  );
  const hasVerifiedBadge = (useNavCapability("useHasVerifiedBadge") ?? useVerifiedBadge)(user);
  const { pathname } = useNavLocation();
  const [currentPath, setCurrentPath] = useState(pathname);

  // .NET changes the URL without remounting. Next updates `pathname` from the request instead.
  useEffect(() => {
    setCurrentPath(pathname);
  }, [pathname]);

  useEffect(() => {
    let oldPath = pathname;
    const observer = new MutationObserver(() => {
      const newPath = new URL(window.location.href).pathname;
      if (oldPath !== newPath) {
        oldPath = newPath;
        setCurrentPath(newPath);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [pathname]);

  const t = useTranslations("CommonUI.Features");
  const tBadges = useTranslations("Feature.ProfileBadges");

  const isPlusSubscriber = (useNavCapability("useIsPlusSubscriber") ?? useNotPlusSubscriber)();

  const friendRequestCount = useCount(
    ["friend-request-count"],
    useNavCapability("getFriendRequestCount"),
  );
  useRealTimeInvalidation("FriendshipNotifications", "friend-request-count");

  const messageUnreadCount = useCount(
    ["message-unread-count"],
    useNavCapability("getMessageUnreadCount"),
  );
  useRealTimeInvalidation("Roblox.Messages.CountChanged", "message-unread-count");

  const tradeInboundCount = useCount(
    ["trade-inbound-count"],
    useNavCapability("getTradeInboundCount"),
  );

  return (
    <nav>
      <ul className="flex flex-col gap-small">
        <ProfileNavItem
          id={id}
          displayName={liveNameForDisplay}
          userName={user.name}
          hasVerifiedBadge={hasVerifiedBadge}
          verifiedBadgeLabel={tBadges("Creator.VerifiedBadgeIconAccessibilityText")}
          isPlusSubscriber={isPlusSubscriber}
        />
        <NavItem
          path="/home"
          isCurrentPath={/^\/([a-z]{2}\/)?home(\/|$)/.test(currentPath)}
          icon="icon-regular-house"
          text={t("Label.sHome")}
        />
        <NavItem
          path="/users/profile"
          isCurrentPath={/^\/([a-z]{2}\/)?users\/(\d+\/)?profile(\/|$)/.test(currentPath)}
          icon="icon-regular-person"
          text={t("Label.sProfile")}
        />
        <BlackbirdNavItem currentPath={currentPath} />
        <MessagesNavItem
          userId={id}
          isDrawerOpen={isDrawerOpen}
          currentPath={currentPath}
          notification={messageUnreadCount ? plusAbbreviate(messageUnreadCount, 500) : undefined}
        />
        <NavItem
          path={friendRequestCount ? "/users/friends#!/friend-requests" : "/users/friends"}
          isCurrentPath={/^\/([a-z]{2}\/)?users\/(\d+\/)?friends(\/|$)/.test(currentPath)}
          icon="icon-regular-two-people"
          text={t("Label.Friends")}
          notification={friendRequestCount ? plusAbbreviate(friendRequestCount, 500) : undefined}
        />
        <NavItem
          path="/my/avatar"
          isCurrentPath={/^\/([a-z]{2}\/)?my\/avatar(\/|$)/.test(currentPath)}
          icon="icon-regular-person-standing"
          text={t("Label.sAvatar")}
        />
        <NavItem
          path="/users/inventory"
          isCurrentPath={/^\/([a-z]{2}\/)?users\/(\d+\/)?inventory(\/|$)/.test(currentPath)}
          icon="icon-regular-backpack"
          text={t("Label.sInventory")}
        />
        <MyLibraryNavItem id={id} currentPath={currentPath} />
        <NavItem
          path="/trades"
          isCurrentPath={/^\/([a-z]{2}\/)?trades(\/|$)/.test(currentPath)}
          icon="icon-regular-hand-two-arrows-horizontal"
          text={t("Label.sTrade")}
          notification={tradeInboundCount ? plusAbbreviate(tradeInboundCount, 999) : undefined}
        />
        <CommunitiesNavItem currentPath={currentPath} />
        <NavItem
          path={new URL("https://blog.roblox.com")}
          isCurrentPath={false}
          icon="icon-regular-fountain-pen-nib"
          text={t("Label.Newsroom")}
        />
        <ShopNavItem />
        <NavItem
          path="/giftcards-us"
          isCurrentPath={/^\/([a-z]{2}\/)?giftcards-us(\/|$)/.test(currentPath)}
          icon="icon-regular-gift-card"
          text={t("Label.GiftCards")}
        />
        <EventNavItem />
      </ul>
    </nav>
  );
}
