"use client";

import Presence from "@rbx/presence";
import { useFullRatingIcon } from "@rbx/friends-common/rating-display";
import type { AnalyticsContext, SduiResolvedAction } from "@rbx/sdui-core";
import { useSduiTranslateWithFallback } from "@rbx/sdui-core/client";
import type { UserId } from "@rbx/www-common/user";
import { useFriendshipStatus } from "../../friendRequestButton/useFriendshipStatus";
import { friendshipStatuses } from "../../friendRequestButton/friendshipStatus";
import { getContextText } from "../getContextText";
import { getShouldDisplayUserSearchTileCta } from "../getShouldDisplayUserSearchTileCta";
import { useFollowingStatus } from "../hooks/useFollowingStatus";
import { useRenameFriendsPolicy } from "../hooks/useRenameFriendsPolicy";
import { useUserSearchProfileInsights } from "../hooks/useUserSearchProfileInsights";
import { useUserBlockStatus } from "../hooks/useUserBlockStatus";
import { selectUserSearchContext } from "../userSearchContext";
import { IN_GAME_PRESENCE_TYPE, ONLINE_PRESENCE_TYPES } from "../userSearchTileConstants";
import { BaseUserSearchTile } from "./BaseUserSearchTile";
import { UserSearchTileAction } from "./UserSearchTileAction";

export interface AuthenticatedUserSearchTileProps {
  analyticsContext?: AnalyticsContext;
  displayName?: string;
  image?: string;
  isPreviousUsernameMatch?: boolean;
  name?: string;
  onActivated?: SduiResolvedAction;
  source?: string;
  targetUserId: string;
  viewerUserId: UserId;
}

export function AuthenticatedUserSearchTile({
  analyticsContext,
  displayName,
  image,
  isPreviousUsernameMatch = false,
  name,
  onActivated,
  source,
  targetUserId,
  viewerUserId,
}: AuthenticatedUserSearchTileProps): React.JSX.Element {
  const translate = useSduiTranslateWithFallback();
  const targetUserIdNumber = Number(targetUserId);
  const presence = Presence.usePresence(targetUserIdNumber, undefined);
  const { friendshipStatus } = useFriendshipStatus(targetUserId);
  const isFollowing = useFollowingStatus(targetUserIdNumber);
  const profileInsights = useUserSearchProfileInsights(targetUserIdNumber);
  const isBlocked = useUserBlockStatus({
    targetUserId: targetUserIdNumber,
    viewerUserId,
  });
  const renameFriendsToConnections = useRenameFriendsPolicy();
  const isInGame = presence.userPresenceType === IN_GAME_PRESENCE_TYPE;
  const isFriend = friendshipStatus === friendshipStatuses.friends;
  const ratingIcon = useFullRatingIcon(presence.universeId);
  // After global rollout, remove this rating-based gate and its hook; retain friend/in-game/unblocked menu eligibility.
  const isFriendMenuEnabled = isFriend && ratingIcon != null;
  const userSearchContext = selectUserSearchContext({
    friendshipStatus,
    isFollowing,
    isInGame,
    isPreviousUsernameMatch,
    isSelf: false,
    lastLocation: presence.lastLocation,
    profileInsights,
    renameFriendsToConnections,
  });
  const ctaState = {
    friendshipStatus,
    isBlocked,
  };
  const actionComponent = getShouldDisplayUserSearchTileCta(ctaState) ? (
    <UserSearchTileAction
      analyticsContext={analyticsContext}
      friendshipStatus={ctaState.friendshipStatus}
      isFriendMenuEnabled={isFriendMenuEnabled}
      presence={presence}
      source={source}
      targetUserId={targetUserId}
    />
  ) : undefined;
  // After global rollout, remove only isFriendMenuEnabled from this condition.
  const canOpenFriendMenu = isFriendMenuEnabled && isFriend && isInGame && !isBlocked;

  return (
    <BaseUserSearchTile
      isFriendMenuEnabled={canOpenFriendMenu}
      targetUserId={targetUserId}
      presence={presence}
      analyticsContext={analyticsContext}
      contextText={getContextText(translate, userSearchContext)}
      displayName={displayName}
      image={image}
      showLegacyOnlineIndicator={ONLINE_PRESENCE_TYPES.has(presence.userPresenceType)}
      name={name}
      onActivated={onActivated}
      actionComponent={actionComponent}
    />
  );
}
