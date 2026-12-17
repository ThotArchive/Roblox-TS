import {
  buildSduiNumericStyle,
  buildSduiTokenClass,
  type SduiTokenOrLiteral,
} from "@rbx/sdui-core";

export function buildLoadMoreButtonStyles({
  gapBeforeLoadMoreButton,
}: {
  gapBeforeLoadMoreButton?: SduiTokenOrLiteral;
}) {
  const buttonGapClass = buildSduiTokenClass(gapBeforeLoadMoreButton, "paddingTop");
  const numericStyle = buildSduiNumericStyle(gapBeforeLoadMoreButton, paddingTop => ({
    paddingTop,
  }));
  const shouldUseDefaultGap = buttonGapClass === undefined && numericStyle.paddingTop === undefined;
  return {
    className: shouldUseDefaultGap ? "padding-top-large" : buttonGapClass,
    style: numericStyle,
  };
}
