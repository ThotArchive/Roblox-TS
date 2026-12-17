import type { CSSProperties } from "react";
import type {
  SduiAspectRatioConfig,
  SduiAspectRatioConstraint,
  SduiAspectType,
  SduiDim2,
  SduiDominantAxis,
} from "../types";
import { buildSizeCss, type BuildSizeCssOptions } from "./valueToCss";

/**
 * Pure-CSS approximation of the engine `UIAspectRatioConstraint`, for components
 * that take an `AspectRatioProp` config.
 *
 * Known web gaps (CSS cannot express these engine behaviors):
 * 1. `fitWithinMaxSize` with `%` width and `%` height cannot compare the two
 *    axes, so it falls back to the dominant axis.
 * 2. `scaleWithParentSize` cannot shrink against the parent's non-dominant axis.
 * 3. A `%` `yScale` inside a parent with `height: auto` resolves to `auto`.
 */

/**
 * Applies the engine defaults to a resolved `AspectRatioProp` config: an unset value
 * defaults to `width` / `fitWithinMaxSize`.
 */
export function parseAspectRatioConstraint({
  dominantAxis,
  aspectType,
}: SduiAspectRatioConfig): SduiAspectRatioConstraint {
  return {
    dominantAxis: dominantAxis ?? "width",
    aspectType: aspectType ?? "fitWithinMaxSize",
  };
}

export interface BuildAspectRatioSizeCssParams {
  size?: SduiDim2;
  aspectRatio?: number;
  /** Engine default: "width". */
  dominantAxis?: SduiDominantAxis;
  /** Engine default: "fitWithinMaxSize". */
  aspectType?: SduiAspectType;
  options?: BuildSizeCssOptions;
}

function buildSingleDimCss(scale: number, offset: number, unit: "%" | "dvh" = "%"): string {
  if (scale === 0) {
    return `${offset}px`;
  }
  if (offset === 0) {
    return `${scale * 100}${unit}`;
  }
  return `calc(${scale * 100}${unit} + ${offset}px)`;
}

export function buildAspectRatioSizeCss({
  size,
  aspectRatio,
  dominantAxis = "width",
  aspectType = "fitWithinMaxSize",
  options,
}: BuildAspectRatioSizeCssParams): CSSProperties {
  if (aspectRatio == null || !Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    return buildSizeCss(size, undefined, options);
  }

  // String form avoids React 17 appending "px" to numeric aspectRatio,
  // and omitting "auto" ensures the requested ratio overrides <img> natural ratio.
  const aspectRatioCss = `${aspectRatio} / 1`;
  const base: CSSProperties = { boxSizing: "border-box" };

  // 1. No `size`: only the ratio.
  if (size == null) {
    return {
      ...base,
      aspectRatio: aspectRatioCss,
    };
  }

  const yUnit = options?.yScaleBasis === "viewport" ? "dvh" : "%";
  const widthCss = buildSingleDimCss(size.xScale, size.xOffset, "%");
  const heightCss = buildSingleDimCss(size.yScale, size.yOffset, yUnit);

  // 2. `size` set.
  // 2A. ScaleWithParentSize: ignore non-dominant requested axis, clamp dominant axis to parent.
  if (aspectType === "scaleWithParentSize") {
    if (dominantAxis === "width") {
      return {
        ...base,
        width: widthCss,
        maxWidth: "100%",
        height: "auto",
        aspectRatio: aspectRatioCss,
      };
    }
    return {
      ...base,
      height: heightCss,
      maxHeight: "100%",
      width: "auto",
      aspectRatio: aspectRatioCss,
    };
  }

  // 2B. FitWithinMaxSize: fit inside requested (W, H) box.
  const xIsFixed = size.xScale === 0;
  const yIsFixed = size.yScale === 0;

  // px × px: exact closed-form math (both axes definite, immune to flex stretch).
  if (xIsFixed && yIsFixed) {
    const maxW = Math.max(0, size.xOffset);
    const maxH = Math.max(0, size.yOffset);
    const width = Math.min(maxW, maxH * aspectRatio);
    const height = width / aspectRatio;
    return {
      ...base,
      width: `${width}px`,
      height: `${height}px`,
    };
  }

  // % × px: clamp width to (yOffset * R) on the SAME axis before aspect-ratio derives height.
  if (!xIsFixed && yIsFixed) {
    const maxWidthFromHeight = Math.max(0, size.yOffset) * aspectRatio;
    return {
      ...base,
      width: widthCss,
      maxWidth: `${maxWidthFromHeight}px`,
      height: "auto",
      aspectRatio: aspectRatioCss,
    };
  }

  // px × %: clamp height to (xOffset / R) on the SAME axis before aspect-ratio derives width.
  if (xIsFixed && !yIsFixed) {
    const maxHeightFromWidth = Math.max(0, size.xOffset) / aspectRatio;
    return {
      ...base,
      height: heightCss,
      maxHeight: `${maxHeightFromWidth}px`,
      width: "auto",
      aspectRatio: aspectRatioCss,
    };
  }

  // % × % (Gap #1 fallback): CSS cannot compare parent-width % vs parent-height %,
  // so fall back to dominantAxis.
  if (dominantAxis === "width") {
    return {
      ...base,
      width: widthCss,
      height: "auto",
      aspectRatio: aspectRatioCss,
    };
  }
  return {
    ...base,
    height: heightCss,
    width: "auto",
    aspectRatio: aspectRatioCss,
  };
}
