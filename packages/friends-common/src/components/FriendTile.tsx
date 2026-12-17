import { JSX } from "react";
import { EventContext } from "@rbx/unified-logging";
import type { TranslateFunction } from "@rbx/core-scripts/legacy/react-utilities";
import Presence from "@rbx/presence";
import { TFriend } from "../types/friendsCarousel";
import FriendTileContent from "./FriendTileContent";
import FriendTileDropDown from "./FriendTileDropdown";
import FriendTilePopover from "./FriendTilePopover";
import useFriendsCarouselClickTracker from "../hooks/useFriendsCarouselClickTracker";
import FriendCarouselNames from "../constants/friendCarouselNames";
import { unavailableFriendName } from "../constants/friendsCarouselConstants";
import { useFullRatingIcon } from "../ratingDisplay";

import { getFriendProfileUrl } from "../utils/getFriendProfileUrl";
import { getFriendGameUrlFromPresence } from "../utils/getFriendGameUrlFromPresence";
import { getFriendTileDropdownWidth } from "../utils/getFriendTileDropdownWidth";

const FriendTile = ({
  friend,
  friendIndex,
  isOwnUser,
  translate,
  canChat,
  carouselName,
  eventContext,
  homePageSessionInfo,
  sortId,
  sortPosition,
  totalNumberOfFriends,
}: {
  friend: TFriend;
  friendIndex: number;
  isOwnUser: boolean;
  translate: TranslateFunction;
  canChat: boolean;
  carouselName: FriendCarouselNames;
  eventContext: EventContext;
  homePageSessionInfo: string | undefined;
  sortId: number | undefined;
  sortPosition: number | undefined;
  totalNumberOfFriends: number;
}): JSX.Element => {
  const userProfileUrl = getFriendProfileUrl(friend.id);
  const displayName = friend.combinedName ?? translate(unavailableFriendName);

  const presence = Presence.usePresence(friend.id, undefined);
  const isInGame = presence.gameId != null;
  const ratingIcon = useFullRatingIcon(isInGame ? presence.universeId : null);
  const userPresenceFull = isInGame ? presence.lastLocation : null;

  const userPresence =
    userPresenceFull != null && userPresenceFull.length > 15
      ? `${userPresenceFull.slice(0, 15)}...`
      : userPresenceFull;

  const gameUrl = getFriendGameUrlFromPresence(presence);

  const sendClickEvent = useFriendsCarouselClickTracker(
    friend,
    friendIndex,
    carouselName,
    eventContext,
    homePageSessionInfo,
    sortId,
    sortPosition,
    totalNumberOfFriends,
  );

  const sendGameRowClickEvent = useFriendsCarouselClickTracker(
    friend,
    friendIndex,
    carouselName,
    eventContext,
    homePageSessionInfo,
    sortId,
    sortPosition,
    totalNumberOfFriends,
    "OpenGameDetails",
  );

  return (
    <div className="friends-carousel-tile">
      <FriendTilePopover
        ariaLabel={displayName}
        trigger={
          <button
            type="button"
            className="options-dropdown"
            id="friend-tile-button"
            onClick={() => {
              /* This component needs to a be a button, but it's onClick should not do anything. */
            }}
          >
            <FriendTileContent
              id={friend.id}
              displayName={displayName}
              userProfileUrl={userProfileUrl}
              userPresence={userPresence}
              translate={translate}
              hasVerifiedBadge={friend.hasVerifiedBadge}
              isRobloxPlus={friend.isRobloxPlus}
              sendClickEvent={sendClickEvent}
            />
          </button>
        }
        content={
          isOwnUser ? (
            <FriendTileDropDown
              friend={friend}
              isInGame={isInGame}
              universeId={presence.universeId ?? 0}
              displayName={displayName}
              userProfileUrl={userProfileUrl}
              userPresence={userPresenceFull}
              translate={translate}
              gameUrl={gameUrl}
              canChat={canChat}
              sendGameRowClickEvent={sendGameRowClickEvent}
            />
          ) : (
            <div />
          )
        }
        dropdownWidth={getFriendTileDropdownWidth({
          userPresence,
          ratingIcon,
        })}
      />
    </div>
  );
};

export default FriendTile;
