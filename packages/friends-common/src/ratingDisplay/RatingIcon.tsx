import { JSX, useEffect, useState } from "react";
import { useFullRatingIcon } from "./useFullRatingIcon";

/**
 * Draws an experience's full rating icon. Renders nothing while loading, on failure, or
 * when there is no icon, so the row looks the same as before in those cases.
 */
const RatingIcon = ({
  universeId,
  className,
}: {
  universeId: number | null | undefined;
  /** Extra classes. The icon's own size is `height-1300`; width follows its aspect ratio. */
  className?: string;
}): JSX.Element | null => {
  const icon = useFullRatingIcon(universeId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // Forget a previous load failure when the icon changes.
  useEffect(() => {
    setFailedSrc(null);
  }, [icon?.src]);

  if (icon === null || failedSrc === icon.src) {
    return null;
  }

  return (
    <img
      src={icon.src}
      alt={icon.alt}
      data-testid="experience-rating-icon"
      className={className ? `shrink-0 height-1300 ${className}` : "shrink-0 height-1300"}
      style={{ aspectRatio: String(icon.aspectRatio), objectFit: "contain" }}
      onError={() => {
        setFailedSrc(icon.src);
      }}
    />
  );
};

export default RatingIcon;
