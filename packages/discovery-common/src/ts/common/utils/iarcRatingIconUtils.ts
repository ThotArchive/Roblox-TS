import type { CSSProperties } from "react";
import environmentUrls from "@rbx/environment-urls";

export type TIarcRatingIconProps = {
  readonly contentId?: string | undefined;
  readonly fallbackContentId?: string | undefined;
  readonly displayText?: string | undefined;
  readonly aspectRatio?: number | undefined;
  /** Used only when fallbackContentId is selected. */
  readonly fallbackAspectRatio?: number | undefined;
  /** Use this class to set the icon's height, including responsive heights. */
  readonly className?: string | undefined;
  readonly maxWidth?: CSSProperties["maxWidth"];
};

export type TIarcRatingIconConfig = {
  readonly src: string;
  readonly alt: string;
  readonly aspectRatio: number | undefined;
};

export function getIarcRatingIconConfig({
  contentId,
  fallbackContentId,
  displayText,
  aspectRatio,
  fallbackAspectRatio,
}: TIarcRatingIconProps): TIarcRatingIconConfig | null {
  const isMainContentIdValid = Boolean(contentId);
  const selectedContentId = isMainContentIdValid ? contentId : fallbackContentId;
  const selectedAspectRatio = isMainContentIdValid ? aspectRatio : fallbackAspectRatio;
  if (
    typeof displayText !== "string" ||
    displayText.trim() === "" ||
    typeof selectedContentId !== "string"
  ) {
    return null;
  }

  const assetId = /^rbxassetid:\/\/([0-9]+)$/.exec(selectedContentId)?.[1];
  if (assetId === undefined || !/[1-9]/.test(assetId)) {
    return null;
  }

  return {
    src: `${environmentUrls.assetDeliveryApi}/v1/asset?id=${encodeURIComponent(assetId)}`,
    alt: displayText,
    aspectRatio:
      typeof selectedAspectRatio === "number" &&
      Number.isFinite(selectedAspectRatio) &&
      selectedAspectRatio > 0
        ? selectedAspectRatio
        : undefined,
  };
}
