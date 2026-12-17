import Presence from "@rbx/presence";
import type { AnalyticsContext } from "@rbx/sdui-core";
import { SduiFriendRequestButton } from "../../friendRequestButton";
import {
  friendshipStatuses,
  type FriendshipStatus,
} from "../../friendRequestButton/friendshipStatus";
import { IN_GAME_PRESENCE_TYPE } from "../userSearchTileConstants";
import { JoinFriendButton } from "./JoinFriendButton";
import "./userSearchPresence.css";

type PresenceData = ReturnType<typeof Presence.usePresence>;

export interface UserSearchTileActionProps {
  isFriendMenuEnabled: boolean;
  analyticsContext: AnalyticsContext | undefined;
  friendshipStatus: FriendshipStatus;
  presence: PresenceData;
  source?: string;
  targetUserId: string;
}

export function UserSearchTileAction({
  analyticsContext,
  friendshipStatus,
  isFriendMenuEnabled,
  presence,
  source,
  targetUserId,
}: UserSearchTileActionProps): React.JSX.Element {
  // After global rollout, remove the rollout prop and legacy Join branch; retain the friend check and request action.
  if (isFriendMenuEnabled && friendshipStatus === friendshipStatuses.friends) {
    return (
      <Presence.PresenceStatusIcon
        // The shared icon reads initialPresence only on mount; refresh it with the parent snapshot.
        key={`${targetUserId}:${presence.userPresenceType}:${presence.lastLocation}`}
        className="sdui-user-search-presence"
        initialPresence={presence}
      />
    );
  }

  const universeId =
    typeof presence.universeId === "number" && presence.universeId > 0
      ? presence.universeId
      : undefined;
  const isInGame =
    presence.userPresenceType === IN_GAME_PRESENCE_TYPE &&
    presence.gameId != null &&
    universeId != null;

  return friendshipStatus === friendshipStatuses.friends && isInGame ? (
    <JoinFriendButton targetUserId={targetUserId} universeId={universeId} />
  ) : (
    <SduiFriendRequestButton
      analyticsContext={analyticsContext}
      size="Small"
      source={source}
      userId={targetUserId}
    />
  );
}
