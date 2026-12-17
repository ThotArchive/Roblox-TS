"use client";

import type { ComponentType } from "react";
import type Presence from "@rbx/presence";
import type { InternalBaseUserSearchTileProps } from "./BaseUserSearchTile";
import { FriendMenuPopover } from "./FriendMenuPopover";

export type WithFriendMenuProps = InternalBaseUserSearchTileProps &
  (
    | {
        isFriendMenuEnabled: true;
        targetUserId: string;
        presence: ReturnType<typeof Presence.usePresence>;
      }
    | {
        isFriendMenuEnabled?: false;
        targetUserId?: string;
        presence?: ReturnType<typeof Presence.usePresence>;
      }
  );

export function withFriendMenu(
  Tile: ComponentType<InternalBaseUserSearchTileProps>,
): ComponentType<WithFriendMenuProps> {
  return function WithFriendMenu({
    isFriendMenuEnabled,
    targetUserId,
    presence,
    ...tileProps
  }: WithFriendMenuProps): React.JSX.Element {
    if (isFriendMenuEnabled) {
      return (
        <FriendMenuPopover
          {...tileProps}
          Tile={Tile}
          targetUserId={targetUserId}
          presence={presence}
        />
      );
    }

    return <Tile {...tileProps} />;
  };
}
