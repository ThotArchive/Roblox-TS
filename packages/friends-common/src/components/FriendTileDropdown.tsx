import { JSX } from "react";
import "@rbx/core-scripts/global";
import { chatService } from "@rbx/core-scripts/legacy/core-roblox-utilities";
import type { TranslateFunction } from "@rbx/core-scripts/legacy/react-utilities";
import { TFriend } from "../types/friendsCarousel";
import { followFriendIntoGame } from "../utils/followFriendIntoGame";
import IARCInGameCard from "./IARCInGameCard";

const FriendTileDropdown = ({
  friend,
  displayName,
  userProfileUrl,
  userPresence,
  isInGame,
  gameUrl,
  universeId,
  canChat,
  translate,
  sendGameRowClickEvent,
}: {
  friend: TFriend;
  displayName: string;
  userProfileUrl: string;
  userPresence: string | null | undefined;
  isInGame: boolean;
  gameUrl: string;
  universeId: number;
  canChat: boolean;
  translate: TranslateFunction;
  sendGameRowClickEvent: () => void;
}): JSX.Element => {
  const launchGame = async () => {
    await followFriendIntoGame({
      friendUserId: friend.id,
      joinAttemptId: friend.presence.gameId ?? "",
    });
  };

  const startChat = () => {
    chatService.startDesktopAndMobileWebChat({ userId: friend.id });
  };

  if (isInGame && userPresence != null) {
    return (
      <IARCInGameCard
        displayName={displayName}
        userPresence={userPresence}
        universeId={universeId}
        userProfileUrl={userProfileUrl}
        canChat={canChat}
        translate={translate}
        launchGame={launchGame}
        gameUrl={gameUrl}
        placeId={friend.presence.placeId ?? null}
        sendGameRowClickEvent={sendGameRowClickEvent}
        startChat={startChat}
      />
    );
  }

  return (
    <div className="friend-tile-dropdown">
      <ul>
        {canChat && (
          <li>
            <button type="button" className="friend-tile-dropdown-button" onClick={startChat}>
              <span className="icon-chat-gray" />{" "}
              {translate("Label.Chat", { username: displayName })}
            </button>
          </li>
        )}
        <li>
          <button
            type="button"
            className="friend-tile-dropdown-button"
            onClick={() => {
              window.open(userProfileUrl);
            }}
          >
            <span className="icon-viewdetails" /> {translate("Label.ViewProfile")}
          </button>
        </li>
      </ul>
    </div>
  );
};
export default FriendTileDropdown;
