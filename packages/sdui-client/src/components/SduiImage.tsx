"use client";

import "./css/sduiImage.css";
import type { CSSProperties, ReactNode } from "react";
import {
  buildAspectRatioSizeCss,
  buildFoundationTokenCss,
  buildObjectFitCss,
  buildSizeCss,
  getSduiToken,
  parseAspectRatioConstraint,
  parseImageString,
  type SduiAspectRatioConfig,
  type SduiDim2,
  type SduiRendererInjectedProps,
  type SduiScaleType,
  type SduiTokenOrLiteral,
} from "@rbx/sdui-core";
import { useResolvedImageUrl } from "../assets/useResolvedImageUrl";
import { ImageWithShimmer } from "./primitives/ImageWithShimmer";
import { WwwThumbnail2d } from "./primitives/WwwThumbnail2d";

/** True for a definite length such as `24px` or `50dvh`; false for `auto` and `%`-based values. */
function isDefiniteCssLength(value: CSSProperties["width"]): boolean {
  return typeof value === "string" && value !== "auto" && !value.includes("%");
}

/**
 * Maps scaleType directly to a CSS `mask-size` value.
 * - `"fit"` → `"contain"` (preserves aspect ratio, fits within box)
 * - `"stretch"` → `"100% 100%"` (fills box, distorts if needed)
 * - everything else → `"cover"` (preserves aspect ratio, fills box)
 */
function buildMaskSizeCss(
  scaleType: SduiScaleType | undefined,
  aspectRatio: number | undefined,
): string {
  if (scaleType === "fit") return "contain";
  if (scaleType === "stretch") return "100% 100%";
  if (scaleType == null && aspectRatio != null) return "contain";
  return "cover";
}

export interface SduiImageProps extends SduiRendererInjectedProps {
  // TODO: Support the remaining Image schema features
  image?: string;
  size?: SduiDim2;
  aspectRatio?: number;
  /**
   * ImageSchema `aspect_ratio_config`. When set, sizing follows the engine
   * `UIAspectRatioConstraint` (see `buildAspectRatioSizeCss` in `@rbx/sdui-core`) and the top-level
   * `aspectRatio` is ignored.
   */
  aspectRatioConfig?: SduiAspectRatioConfig;
  /**
   * ImageSchema `scale_type`, already parsed by `ScaleTypeProp`
   * (`stretch` | `slice` | `tile` | `fit` | `crop`).
   */
  scaleType?: SduiScaleType;
  /**
   * Foundation color token (e.g. `"Color.Content.Emphasis"`) used to tint
   * monochrome (white-on-transparent) images. The image is rendered as a CSS
   * mask and the token color is applied as the background — this adapts
   * automatically to light/dark theme.
   */
  imageStyle?: SduiTokenOrLiteral | null;
  alt?: string;
}

export function SduiImage({
  image,
  size,
  aspectRatio,
  aspectRatioConfig,
  scaleType,
  imageStyle: imageStyleProp,
  alt = "",
}: SduiImageProps) {
  // parse rbxassetid or rbxthumb
  const parsedImage = image ? parseImageString(image) : null;
  const assetId = parsedImage?.kind === "asset" ? parsedImage.assetId : undefined;
  // TODO: The single asset API is a short-term fix; API selection should eventually be template-driven.
  const { src, status } = useResolvedImageUrl(assetId, true);
  const fillsBox = scaleType != null && aspectRatio == null;
  const tintClass = buildFoundationTokenCss(getSduiToken(imageStyleProp ?? undefined), "content");
  // With `aspectRatioConfig`, its ratio replaces the top-level `aspectRatio`.
  const effectiveAspectRatio =
    aspectRatioConfig != null ? aspectRatioConfig.aspectRatio : aspectRatio;
  const objectFit =
    scaleType != null
      ? buildObjectFitCss(scaleType)
      : effectiveAspectRatio != null
        ? "contain"
        : undefined;

  // TODO: Convert image container inline styles to Tailwind classes.
  const defaultImageStyle: CSSProperties = {
    ...(size != null ? buildSizeCss(size) : {}),
    ...(aspectRatio != null
      ? {
          width: "100%",
          position: "relative",
          overflow: "hidden",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "column",
        }
      : {}),
    ...(fillsBox
      ? {
          position: "relative",
          overflow: "hidden",
        }
      : {}),
  };

  const defaultInnerContainerStyle: CSSProperties | undefined =
    aspectRatio != null
      ? {
          aspectRatio: `${aspectRatio} / 1`,
          minWidth: "100%",
          flex: 1,
          ...(tintClass != null ? { position: "relative" as const } : {}),
        }
      : fillsBox
        ? {
            width: "100%",
            height: "100%",
            ...(tintClass != null ? { position: "relative" as const } : {}),
          }
        : tintClass != null
          ? { position: "relative" as const }
          : undefined;

  // Aspect-ratio constraint: only when the template sets `aspectRatioConfig`. Otherwise the
  // default styles above apply.
  const constrainedSizeStyle =
    aspectRatioConfig != null
      ? buildAspectRatioSizeCss({
          size,
          aspectRatio: aspectRatioConfig.aspectRatio,
          ...parseAspectRatioConstraint(aspectRatioConfig),
        })
      : undefined;

  const imageStyle: CSSProperties =
    constrainedSizeStyle != null
      ? { ...constrainedSizeStyle, position: "relative", overflow: "hidden" }
      : defaultImageStyle;
  // When a definite (non-%) axis drives the box, take the content out of flow so the image's
  // natural size cannot leak into the box's intrinsic size. For `%`-driven or unsized boxes,
  // keep the content in normal flow so shrink-to-fit parents don't collapse to 0 × 0 after load.
  const constrainedHasDefiniteAxis =
    constrainedSizeStyle != null &&
    (isDefiniteCssLength(constrainedSizeStyle.width) ||
      isDefiniteCssLength(constrainedSizeStyle.height));
  const innerContainerStyle: CSSProperties | undefined =
    constrainedSizeStyle != null
      ? constrainedHasDefiniteAxis
        ? { position: "absolute", inset: 0 }
        : {
            width: "100%",
            height: "100%",
            ...(tintClass != null ? { position: "relative" as const } : {}),
          }
      : defaultInnerContainerStyle;
  // Constrained boxes set `shrink-0` so flex shrinking cannot distort the ratio. Boxes sized with
  // CSS `aspect-ratio` leave one axis `auto`, which a flex parent's default `align-items: stretch`
  // will stretch if it falls on the cross axis, so they also set `self-start`. Because CSS cannot
  // inspect the parent's `flex-direction` or `align-items`, `self-start` overrides `items-center`
  // and `items-end` on non-`px × px` boxes. Center those with a wrapper or a `px × px` size.
  // `px × px` boxes have two definite axes, so flex stretch cannot affect them and they skip
  // `self-start`.
  const imageClassName =
    constrainedSizeStyle != null
      ? constrainedSizeStyle.aspectRatio == null
        ? "shrink-0"
        : "shrink-0 self-start"
      : undefined;

  const renderImageContainer = (content?: ReactNode) => (
    <div data-testid="sdui-image" className={imageClassName} style={imageStyle}>
      <div data-testid="sdui-image-container" style={innerContainerStyle}>
        {content}
      </div>
    </div>
  );

  // No image configured: empty container
  if (!image || parsedImage == null) return renderImageContainer();

  // Thumbnail images delegate to Thumbnail2d which owns its own shimmer.
  if (parsedImage.kind === "thumbnail") {
    const objectFitClass = objectFit != null ? `object-fit-${objectFit}` : undefined;
    return renderImageContainer(
      <WwwThumbnail2d
        thumbnail={parsedImage.thumbnail}
        containerClassName="sdui-thumbnail-image-container"
        imgClassName={objectFitClass}
        altName={alt}
      />,
    );
  }

  // Asset resolution failed: show broken-image icon (matches Thumbnail2d error behavior)
  if (status === "error") return renderImageContainer(<ImageWithShimmer errored />);

  return renderImageContainer(
    <ImageWithShimmer
      src={src}
      alt={alt}
      tintClass={tintClass}
      maskSize={tintClass != null ? buildMaskSizeCss(scaleType, effectiveAspectRatio) : undefined}
      imgStyle={
        objectFit != null
          ? {
              width: "100%",
              height: "100%",
              objectFit,
            }
          : undefined
      }
    />,
  );
}
