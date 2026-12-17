import { useState } from "react";
import classNames from "classnames";
import type { TIarcRatingIconProps } from "../utils/iarcRatingIconUtils";
import { getIarcRatingIconConfig } from "../utils/iarcRatingIconUtils";

export default function IarcRatingIcon(props: TIarcRatingIconProps): React.JSX.Element | null {
  const icon = getIarcRatingIconConfig(props);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (icon === null || failedSrc === icon.src) {
    return null;
  }

  return (
    <img
      src={icon.src}
      alt={icon.alt}
      className={classNames("block", props.className)}
      style={{
        aspectRatio: icon.aspectRatio === undefined ? undefined : String(icon.aspectRatio),
        width: "auto",
        maxWidth: props.maxWidth,
        objectFit: "contain",
      }}
      onError={() => setFailedSrc(icon.src)}
    />
  );
}
