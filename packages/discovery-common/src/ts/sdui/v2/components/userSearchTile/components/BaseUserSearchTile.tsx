"use client";

import classNames from "classnames";
import type { AnalyticsContext, SduiResolvedAction } from "@rbx/sdui-core";
import { SduiBadgeTile } from "@rbx/sdui-client";
import { SduiSlotOverlay } from "../../SduiSlotOverlay";
import { UserSearchTileFooter } from "./UserSearchTileFooter";
import { withFriendMenu, type WithFriendMenuProps } from "./withFriendMenu";

const CIRCULAR_RADIUS = { kind: "numeric", value: 9999 } as const;
const ZERO_PADDING = { kind: "numeric", value: 0 } as const;
const THUMBNAIL_PADDING = { kind: "numeric", value: 5 } as const;
const OVERLAY_PADDING = { kind: "numeric", value: 10 } as const;
const TITLE_FONT = { kind: "token", value: "Typography.TitleLarge" } as const;
const THUMBNAIL_BACKGROUND = {
  kind: "token",
  value: "Color.Shift.Shift_300",
} as const;

export interface InternalBaseUserSearchTileProps {
  actionComponent?: React.ReactNode;
  analyticsContext?: AnalyticsContext;
  contextText?: string;
  displayName?: string;
  image?: string;
  // This is a legacy online indicator and will be cleaned up by social team in the future.
  showLegacyOnlineIndicator: boolean;
  name?: string;
  onActivated?: SduiResolvedAction;
}

function InternalBaseUserSearchTile({
  actionComponent,
  analyticsContext,
  contextText,
  displayName,
  image,
  showLegacyOnlineIndicator,
  name,
  onActivated,
}: InternalBaseUserSearchTileProps): React.JSX.Element {
  const username = name?.trim() ?? "";
  const visibleName = displayName?.trim() || username;

  return (
    <div
      data-sdui-user-search-tile
      className={classNames({
        "[&_.sdui-tile-title::before]:[content:'']": showLegacyOnlineIndicator,
        "[&_.sdui-tile-title::before]:inline-block": showLegacyOnlineIndicator,
        "[&_.sdui-tile-title::before]:size-200": showLegacyOnlineIndicator,
        "[&_.sdui-tile-title::before]:radius-circle": showLegacyOnlineIndicator,
        "[&_.sdui-tile-title::before]:bg-system-success": showLegacyOnlineIndicator,
        "[&_.sdui-tile-title::before]:[margin-inline-end:var(--size-100)]":
          showLegacyOnlineIndicator,
      })}
    >
      <SduiBadgeTile
        analyticsContext={analyticsContext}
        ariaLabel={visibleName}
        cornerRadius={CIRCULAR_RADIUS}
        footerComponent={<UserSearchTileFooter contextText={contextText} username={username} />}
        image={image}
        imageAspectRatio={1}
        imageCornerRadius={CIRCULAR_RADIUS}
        imagePadding={ZERO_PADDING}
        isContained={false}
        onActivated={onActivated}
        thumbnailBackgroundStyle={THUMBNAIL_BACKGROUND}
        thumbnailOverlayComponent={
          actionComponent == null ? undefined : (
            <SduiSlotOverlay bottomRightSlot={actionComponent} padding={OVERLAY_PADDING} />
          )
        }
        thumbnailPadding={THUMBNAIL_PADDING}
        titleFont={TITLE_FONT}
        titleText={visibleName}
        titleTextXAlignment="center"
      />
    </div>
  );
}

export type BaseUserSearchTileProps = WithFriendMenuProps;

export const BaseUserSearchTile = withFriendMenu(InternalBaseUserSearchTile);
