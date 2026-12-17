/**
 * Edge length in pixels of the square `GameIcon` thumbnails that the universe store's `icon`
 * (`small`) and `largeIcon` (`large`) fields bind. Client code that prepares those images ahead of
 * the tile, such as the `prewarm_icon` and `prewarm_large_icon` client hints, must request the same
 * sizes, or it warms an image no tile reads.
 */
export const GAME_ICON_SIZE = {
  small: 150,
  large: 512,
} as const;
