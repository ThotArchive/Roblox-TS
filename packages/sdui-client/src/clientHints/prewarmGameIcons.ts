import { GAME_ICON_SIZE, type SduiClientHintHandler } from "@rbx/sdui-core";
import { prefetchThumbnail2d } from "@rbx/thumbnail-common";
import { toThumbnail2dParams } from "../utils/toThumbnail2dParams";

const UNIVERSE_ID_KEY = "universeId";

/**
 * Fixed size per hint name, matching Lua's `GameIconSize`: `prewarm_icon` is the size
 * `universe.icon` binds (150x150) and `prewarm_large_icon` the size `universe.largeIcon` binds
 * (512x512). The sizes come from `GAME_ICON_SIZE`, which the store also uses, so the prewarm
 * cannot drift from what the tile renders. The template picks the tag that matches its tile image.
 * A prewarm for any other size fills a cache entry no tile reads.
 *
 * This can later move to a size chosen from the declaring template's image binding, or from the
 * runtime viewport and a size mapping, so the prefetch follows what the tile will actually render.
 */
const squareIconSize = (edge: number): string => `${edge}x${edge}`;
const SMALL_GAME_ICON_SIZE = squareIconSize(GAME_ICON_SIZE.small);
const LARGE_GAME_ICON_SIZE = squareIconSize(GAME_ICON_SIZE.large);

function addUniverseIds(node: unknown, universeIds: Set<string>): void {
  if (Array.isArray(node)) {
    for (const value of node) addUniverseIds(value, universeIds);
    return;
  }
  if (typeof node !== "object" || node === null) return;
  for (const [key, value] of Object.entries(node)) {
    if (key === UNIVERSE_ID_KEY && (typeof value === "string" || typeof value === "number")) {
      const universeId = String(value);
      if (universeId !== "" && universeId !== "0") universeIds.add(universeId);
    } else if (typeof value === "object" && value !== null) {
      addUniverseIds(value, universeIds);
    }
  }
}

/** Every distinct `universeId` in the subtrees, in first-seen order. */
export function collectUniverseIds(subtrees: readonly Record<string, unknown>[]): string[] {
  const universeIds = new Set<string>();
  for (const subtree of subtrees) addUniverseIds(subtree, universeIds);
  return [...universeIds];
}

/**
 * Resolves the game icon URL of every universe in the hinted rows as soon as the response lands,
 * rather than when each tile mounts. Prefetches issued in one tick share `/v1/batch` requests,
 * and tiles mounted later read the cached URLs. The params must match what `WwwThumbnail2d`
 * derives from the tile's `rbxthumb://` image (see `toThumbnail2dParams`), or the prefetch fills a
 * cache entry no tile reads.
 */
const createGameIconPrewarm =
  (size: string): SduiClientHintHandler =>
  (subtrees, { queryClient }) => {
    for (const universeId of collectUniverseIds(subtrees)) {
      const targetId = Number(universeId);
      if (!Number.isFinite(targetId)) continue;
      const params = toThumbnail2dParams({ type: "GameIcon", targetId, size });
      if (params == null) continue;
      // eslint-disable-next-line no-void, @rbx/promises/prefer-query-mutation -- a cache warm-up outside React; prefetchThumbnail2d never rejects
      void prefetchThumbnail2d(queryClient, params);
    }
  };

/** Handler for the `prewarm_icon` client hint. */
export const prewarmGameIcons = createGameIconPrewarm(SMALL_GAME_ICON_SIZE);

/** Handler for the `prewarm_large_icon` client hint. */
export const prewarmLargeGameIcons = createGameIconPrewarm(LARGE_GAME_ICON_SIZE);
