import classNames from "classnames";
import type { KeyboardEvent, MouseEvent } from "react";
import { Badge, IconButton } from "@rbx/foundation-ui";
import {
  DisplayNameBadges,
  useIsPlusBadgeEnabled,
  PLUS_BADGE_ARIA_LABEL,
  PLUS_BADGE_ARIA_LABEL_KEY,
} from "@rbx/identity-badges";
import useChatTranslate from "../../hooks/useChatTranslate";
import { CHAT_MODERATION_TYPE } from "../../constants/chatPolicyConstants";
import type { TChatConversation } from "../../types/chat";
import { presenceDotClassByType } from "../../utils/presenceStyles";
import AvatarHeadshot from "../AvatarHeadshot";

type TDialogHeaderProps = {
  conversation: TChatConversation;
  onClose?: (layoutId: string) => void;
  /** Omit to make the header static: not a collapse button, and no unread badge. */
  onToggleCollapsed?: (layoutId: string) => void;
  onOpenDetails: (layoutId: string) => void;
  /** Shows a back arrow at the start instead of the close button. */
  onBack?: (layoutId: string) => void;
  /** Shows a Minimize button, for a window whose own Minimize is hidden behind this chat. */
  onMinimize?: () => void;
};

const DialogHeader = ({
  conversation,
  onClose,
  onToggleCollapsed,
  onOpenDetails,
  onBack,
  onMinimize,
}: TDialogHeaderProps) => {
  const translate = useChatTranslate();
  const primaryParticipant = conversation.participants[0];
  const isPlusBadgeEnabled = useIsPlusBadgeEnabled();
  // SUBS-5048: Plus badge only renders for Direct (1:1) conversations
  // because group titles are a comma-joined list, not a single user.
  const showPlusBadge =
    isPlusBadgeEnabled &&
    conversation.dialogType === "Direct" &&
    primaryParticipant?.isRobloxPlus === true;
  const showUnfilteredChatIndicator =
    conversation.moderationType === CHAT_MODERATION_TYPE.trusted_comms;
  const unfilteredChatLabel = showUnfilteredChatIndicator
    ? translate("Label.UnfilteredChat")
    : undefined;
  const headerLabel = unfilteredChatLabel
    ? `${conversation.title}, ${unfilteredChatLabel}`
    : conversation.title;
  const collapseButtonProps = onToggleCollapsed
    ? {
        role: "button",
        tabIndex: 0,
        onClick: () => {
          onToggleCollapsed(conversation.layoutId);
        },
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggleCollapsed(conversation.layoutId);
          }
        },
        "aria-label": headerLabel,
        "aria-expanded": conversation.isCollapsed !== true,
      }
    : { role: "group", "aria-label": headerLabel };
  // Mouse shortcut to Chat details from the avatar and the title text, only in a static header. A
  // collapsible header stays one collapse button. These targets stay hidden and unfocusable;
  // keyboard and screen reader users open details with the gear.
  const openDetailsFromHeader = onToggleCollapsed
    ? undefined
    : () => {
        onOpenDetails(conversation.layoutId);
      };

  return (
    <div
      className={classNames(
        "react-chat-dialog-header react-chat-pane-header react-chat-top-radius flex width-full shrink-0 items-center gap-small overflow-hidden bg-surface-100 padding-x-small padding-y-small",
        { "cursor-pointer": onToggleCollapsed },
      )}
      {...collapseButtonProps}
    >
      {onBack && (
        <IconButton
          ariaLabel={translate("Action.Back")}
          icon="icon-regular-chevron-large-left"
          size="Small"
          variant="Utility"
          isCircular
          onClick={(event: MouseEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            onBack(conversation.layoutId);
          }}
        />
      )}
      <div
        className="react-chat-dialog-header-main flex min-width-0 grow-1 items-center gap-small overflow-hidden"
        aria-hidden="true"
        data-testid="react-chat-dialog-header-main"
      >
        {primaryParticipant && (
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- see openDetailsFromHeader
          <span
            className={classNames("react-chat-dialog-avatar-wrap relative shrink-0", {
              "cursor-pointer": openDetailsFromHeader,
            })}
            onClick={openDetailsFromHeader}
          >
            <AvatarHeadshot
              userId={primaryParticipant.id}
              displayName={primaryParticipant.displayName}
              containerClassName="size-800 radius-circle bg-shift-300 clip"
            />
            {primaryParticipant.presence !== "Offline" && (
              <span
                className={classNames(
                  "react-chat-dialog-presence-dot absolute radius-circle stroke-standard",
                  presenceDotClassByType[primaryParticipant.presence],
                )}
              />
            )}
          </span>
        )}
        <span className="flex min-width-0 grow-1 flex-col">
          <span className="flex min-width-0 items-center gap-xsmall">
            <span
              className="react-chat-dialog-title min-width-0 grow-1 text-title-medium content-emphasis text-truncate-end"
              data-testid="react-chat-dialog-title"
            >
              {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- see openDetailsFromHeader */}
              <span
                className={classNames({ "cursor-pointer": openDetailsFromHeader })}
                onClick={openDetailsFromHeader}
              >
                {conversation.title}
              </span>
            </span>
            {showPlusBadge && (
              <span className="shrink-0">
                <DisplayNameBadges
                  isRobloxPlus
                  size="Small"
                  plusBadgeAriaLabel={translate(
                    PLUS_BADGE_ARIA_LABEL_KEY,
                    undefined,
                    PLUS_BADGE_ARIA_LABEL,
                  )}
                />
              </span>
            )}
          </span>
          {unfilteredChatLabel && (
            <span className="text-caption-medium content-default text-truncate-end">
              {unfilteredChatLabel}
            </span>
          )}
        </span>
      </div>
      <div className="react-chat-dialog-header-actions flex shrink-0 items-center gap-xsmall">
        {onToggleCollapsed && conversation.unreadCount > 0 && (
          <span className="react-chat-dialog-unread-badge shrink-0">
            <Badge label={String(conversation.unreadCount)} variant="Emphasis" />
          </span>
        )}
        <IconButton
          ariaLabel={translate("Label.ChatDetails")}
          icon="icon-regular-gear"
          size="Small"
          variant="Utility"
          isCircular
          onClick={(event: MouseEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            onOpenDetails(conversation.layoutId);
          }}
        />
        {onMinimize && (
          <IconButton
            ariaLabel={translate("Label.MinimizeChat", undefined, "Minimize chat")}
            icon="icon-regular-chevron-large-down"
            size="Small"
            variant="Utility"
            isCircular
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              event.stopPropagation();
              onMinimize();
            }}
          />
        )}
        {!onBack && onClose && (
          <IconButton
            ariaLabel={translate("Action.Close")}
            icon="icon-regular-x"
            size="Small"
            variant="Utility"
            isCircular
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              event.stopPropagation();
              onClose(conversation.layoutId);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default DialogHeader;
