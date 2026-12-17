import type { FullRatingIcon } from "../ratingDisplay/ratingDisplay";

const DROPDOWN_WIDTH = 240;
const DROPDOWN_WIDTH_INGAME = 260;
// The app join card widens from 260 to 300 to fit the rating logo.
const DROPDOWN_WIDTH_INGAME_WITH_LOGO = 300;

export function getFriendTileDropdownWidth({
  userPresence,
  ratingIcon,
}: {
  userPresence: string | null | undefined;
  ratingIcon: FullRatingIcon | null;
}): number {
  if (userPresence == null) return DROPDOWN_WIDTH;
  return ratingIcon != null ? DROPDOWN_WIDTH_INGAME_WITH_LOGO : DROPDOWN_WIDTH_INGAME;
}
