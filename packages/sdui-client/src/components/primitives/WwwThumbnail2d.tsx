import { useState } from "react";
import { clsx } from "clsx";
import { Thumbnail2d } from "@rbx/thumbnail-common";
import type { RbxThumbParams } from "@rbx/sdui-core";
import { toThumbnail2dParams } from "../../utils/toThumbnail2dParams";

type WwwThumbnail2dProps = {
  thumbnail: RbxThumbParams;
  containerClassName?: string;
  imgClassName?: string;
  altName?: string;
};

function WwwThumbnail2dInner({
  thumbnail,
  containerClassName,
  imgClassName,
  altName,
}: WwwThumbnail2dProps): React.JSX.Element {
  // www-common Thumbnail2d does not mark an image that is still downloading, so mark it here for the
  // game tile shimmer in sduiGameTile.css.
  const [isLoaded, setIsLoaded] = useState(false);
  const params = toThumbnail2dParams(thumbnail);
  if (params == null) {
    return <span className={clsx("thumbnail-2d-container icon-broken", containerClassName)} />;
  }
  return (
    <Thumbnail2d
      {...params}
      containerClassName={containerClassName}
      imgClassName={clsx(imgClassName, !isLoaded && "sdui-thumbnail-loading")}
      altName={altName}
      onLoad={() => {
        setIsLoaded(true);
      }}
    />
  );
}

/**
 * www-common Thumbnail2d for an `rbxthumb://` image. The type comes from the server, so one
 * Thumbnail2d does not support gets the same broken-image state as a thumbnail that fails to load.
 */
export function WwwThumbnail2d(props: WwwThumbnail2dProps): React.JSX.Element {
  const { type, targetId, size } = props.thumbnail;
  // Remount when the image changes so the loaded state resets without an Effect.
  return <WwwThumbnail2dInner {...props} key={`${type}:${targetId}:${size}`} />;
}
