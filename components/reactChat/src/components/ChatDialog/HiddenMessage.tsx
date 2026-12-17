import { Icon } from "@rbx/foundation-ui";
import useChatTranslate from "../../hooks/useChatTranslate";

/**
 * App Chat parity (`HiddenMessage.lua`): a message the server withheld from this viewer (age check,
 * age band, chat settings, ...) shows as a fixed-size incoming bubble with a muted lock icon. It is a
 * static placeholder: no text, no actions, and never any message content.
 */
const HiddenMessage = () => (
  <div
    data-testid="react-chat-hidden-message"
    className="react-chat-message-bubble react-chat-message-bubble-incoming flex width-[180px] height-[40px] items-center justify-center"
  >
    <Icon
      data-testid="react-chat-hidden-message-icon"
      className="content-muted"
      name="icon-regular-lock-closed"
      size="Medium"
      aria-hidden="true"
    />
  </div>
);

/**
 * The caption under a hidden message. Like App Chat's `Notice`, it sits below the avatar row, so the
 * avatar lines up with the lock bubble rather than the caption.
 */
export const HiddenMessageCaption = () => {
  const translate = useChatTranslate();

  return (
    <span className="react-chat-hidden-message-caption text-caption-small content-muted padding-x-small">
      {translate("Label.MessageNotAvailable", undefined, "This message is not available")}
    </span>
  );
};

export default HiddenMessage;
