"use client";

import { useState, type ComponentType } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@rbx/foundation-ui";
import { FriendTileDropdown } from "@rbx/friends-common";
import {
  getFriendGameUrlFromPresence,
  getFriendProfileUrl,
  getFriendTileDropdownWidth,
} from "@rbx/friends-common/utils";
import { useFullRatingIcon } from "@rbx/friends-common/rating-display";
import type Presence from "@rbx/presence";
import { useSduiTranslateWithFallback } from "@rbx/sdui-core/client";
import { IN_GAME_PRESENCE_TYPE, ONLINE_PRESENCE_TYPES } from "../userSearchTileConstants";
import type { InternalBaseUserSearchTileProps } from "./BaseUserSearchTile";

interface FriendMenuPopoverProps extends InternalBaseUserSearchTileProps {
  Tile: ComponentType<InternalBaseUserSearchTileProps>;
  targetUserId: string;
  presence: ReturnType<typeof Presence.usePresence>;
}

export function FriendMenuPopover({
  Tile,
  targetUserId,
  presence,
  ...tileProps
}: FriendMenuPopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const translate = useSduiTranslateWithFallback();
  const ratingIcon = useFullRatingIcon(presence.universeId);
  const username = tileProps.name?.trim() ?? "";
  const displayName = tileProps.displayName?.trim() || username;
  const isInGame = presence.userPresenceType === IN_GAME_PRESENCE_TYPE;
  const profileUrl = tileProps.onActivated?.href ?? getFriendProfileUrl(targetUserId);

  const tileOnActivated = {
    onActivated: () => setOpen(true),
    onActivatedAsync: () => {
      setOpen(true);
      return Promise.resolve();
    },
  };
  const friend = {
    id: Number(targetUserId),
    combinedName: displayName,
    hasVerifiedBadge: false,
    presence: {
      isOnline: ONLINE_PRESENCE_TYPES.has(presence.userPresenceType),
      isInGame,
      ...(presence.gameId != null && { gameId: presence.gameId }),
      ...(presence.placeId != null && { placeId: presence.placeId }),
    },
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div>
          <Tile {...tileProps} onActivated={tileOnActivated} />
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="bottom"
        align="center"
        sideOffset={0}
        collisionPadding={24}
        ariaLabel={displayName}
      >
        <div
          style={{
            width: getFriendTileDropdownWidth({
              userPresence: presence.lastLocation,
              ratingIcon,
            }),
          }}
        >
          <FriendTileDropdown
            friend={friend}
            displayName={displayName}
            userProfileUrl={profileUrl}
            userPresence={presence.lastLocation}
            isInGame={isInGame && presence.gameId != null}
            universeId={presence.universeId ?? 0}
            gameUrl={getFriendGameUrlFromPresence(presence)}
            canChat={false}
            translate={(key, parameters, fallback) => translate(key, fallback ?? "", parameters)}
            sendGameRowClickEvent={() => undefined}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
