import { isThumbnailType, type Thumbnail2dQueryParams } from "@rbx/thumbnail-common";
import type { RbxThumbParams } from "@rbx/sdui-core";

/**
 * The thumbnail request an `rbxthumb://` image renders. Prefetches must build the same params to
 * fill the cache entry the rendered `Thumbnail2d` reads. `null` for a type thumbnails cannot serve.
 */
export function toThumbnail2dParams(thumbnail: RbxThumbParams): Thumbnail2dQueryParams | null {
  const { type, targetId, size, includeBackground, includeProfileFrame } = thumbnail;
  if (!isThumbnailType(type)) return null;
  return { type, targetId, size, format: "webp", includeBackground, includeProfileFrame };
}
