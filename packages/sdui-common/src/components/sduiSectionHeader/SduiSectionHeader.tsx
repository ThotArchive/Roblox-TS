"use client";
import { type ReactNode } from "react";
import { clsx } from "clsx";
import {
  buildFoundationTokenCss,
  buildSduiNumericStyle,
  getSduiToken,
  type SduiRendererInjectedProps,
  type SduiResolvedAction,
  type SduiTokenOrLiteral,
} from "@rbx/sdui-core";
import { SduiTextIconRow } from "../sduiTextIconRow/SduiTextIconRow";
import { ActionWrapper } from "../primitives/ActionWrapper";
import { SDUI_SECTION_HEADER_DEFAULTS } from "../../consts/defaults";

export interface SduiSectionHeaderProps extends SduiRendererInjectedProps {
  // TODO: Support onSubtitleActivated
  subtitleText?: string;
  titleText?: string;
  /** Renders the title as a semantic heading (e.g. "h1"). */
  titleHeadingLevel?: string;
  /** Renders the subtitle as a semantic heading. */
  subtitleHeadingLevel?: string;
  verticalGap?: SduiTokenOrLiteral;
  onTitleActivated?: SduiResolvedAction;
  titleIcon?: string;
  titleIconWidth?: number;
  /** Gap between title text and title icon. Has no effect if titleIcon is not provided. */
  titleGap?: SduiTokenOrLiteral;
  /** Optional right-side slot (e.g. info tooltip). */
  iconComponent?: ReactNode;
  /** Optional trailing slot after the icon component. */
  rightComponent?: ReactNode;
}

/** Matches Lua: hide only when nil or exact "". Whitespace-only is real content. */
function hasSubtitleText(subtitleText: string | undefined): subtitleText is string {
  return subtitleText != null && subtitleText !== "";
}

export function SduiSectionHeader({
  subtitleText,
  titleText,
  titleHeadingLevel,
  subtitleHeadingLevel,
  verticalGap,
  onTitleActivated,
  titleIcon,
  titleIconWidth,
  titleGap,
  iconComponent,
  rightComponent,
}: SduiSectionHeaderProps) {
  const verticalGapToken =
    verticalGap == null ? SDUI_SECTION_HEADER_DEFAULTS.verticalGap : getSduiToken(verticalGap);

  const titleSubtitleContainerClassName = clsx(
    "flex",
    "min-width-0",
    "fill",
    "width-full",
    "flex-col",
    "items-start",
    buildFoundationTokenCss(verticalGapToken, "gap"),
  );
  const titleSubtitleContainerStyle = buildSduiNumericStyle(verticalGap, px => ({ gap: px }));

  const titleRow =
    titleText != null ? (
      <SduiTextIconRow
        text={titleText}
        textColor={SDUI_SECTION_HEADER_DEFAULTS.titleColor}
        fontStyle={SDUI_SECTION_HEADER_DEFAULTS.titleFontStyle}
        textHeadingLevel={titleHeadingLevel}
        icon={titleIcon}
        iconWidth={titleIconWidth}
        gap={titleGap}
      />
    ) : null;

  const subtitleRow = hasSubtitleText(subtitleText) ? (
    <SduiTextIconRow
      text={subtitleText}
      textColor={SDUI_SECTION_HEADER_DEFAULTS.subtitleColor}
      fontStyle={SDUI_SECTION_HEADER_DEFAULTS.subtitleFontStyle}
      textHeadingLevel={subtitleHeadingLevel}
    />
  ) : null;

  return (
    <div
      data-testid="section-header"
      className="relative flex width-full items-center justify-between"
    >
      <div
        data-testid="section-header-title-subtitle-container"
        className="min-width-0 fill width-full"
      >
        <ActionWrapper
          href={onTitleActivated?.href}
          clientNavigation={onTitleActivated?.clientNavigation}
          onClick={onTitleActivated?.onActivated}
          ariaLabel={onTitleActivated != null ? titleText : undefined}
          className={titleSubtitleContainerClassName}
          style={titleSubtitleContainerStyle}
        >
          {titleRow}
          {subtitleRow}
        </ActionWrapper>
      </div>
      {rightComponent != null ? (
        <div className="flex shrink-0 items-center gap-small">
          {iconComponent}
          {rightComponent}
        </div>
      ) : (
        iconComponent
      )}
    </div>
  );
}
