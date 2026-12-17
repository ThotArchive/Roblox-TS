import { retryPendingThumbnail, THUMBNAIL_PENDING } from "./pendingPoll";
import { resolveThumbnail } from "./thumbnailService";
import { resolveIncludeBackground } from "./headshotBackground";
import {
  logMeasurement,
  metricThumbnailType,
  shouldSampleMeasurement,
} from "./thumbnailMeasurement";
import type { ResolvedThumbnail, ThumbnailFormat, ThumbnailType } from "./types";

/** The request identity of a 2D thumbnail: every field that changes which image is fetched. */
export type Thumbnail2dQueryParams = {
  targetId: number | string;
  type: ThumbnailType;
  size?: string;
  format?: ThumbnailFormat;
  version?: number | string;
  headShape?: string;
  includeBackground?: boolean;
  /** AvatarHeadShot only — server composites the user's profile frame into the image. */
  includeProfileFrame?: boolean;
};

export type Thumbnail2dQueryOptions = {
  queryKey: readonly unknown[];
  queryFn: () => Promise<ResolvedThumbnail>;
  staleTime: number;
  retry: typeof retryPendingThumbnail;
};

/**
 * Query options shared by `Thumbnail2d` and {@link prefetchThumbnail2d}, so a prefetched
 * thumbnail lands under the exact key the component reads.
 *
 * With `prefetch`, the result is marked `prefetched` and no status count is logged: the icon may
 * never be shown, and a tile that does show it reports load metrics only if it waited for the
 * fetch (see `Thumbnail2d`).
 */
export function getThumbnail2dQueryOptions(
  params: Thumbnail2dQueryParams,
  { prefetch = false }: { prefetch?: boolean } = {},
): Thumbnail2dQueryOptions {
  const { targetId, type, size, format, version, headShape, includeProfileFrame } = params;
  const includeBackground = resolveIncludeBackground(type, params.includeBackground);
  const queryKey = [
    "thumbnail-2d",
    type,
    targetId,
    size,
    format,
    version,
    headShape,
    includeBackground,
    includeProfileFrame,
  ];
  return {
    queryKey,
    // Resolved thumbnails rarely change and a new version is a new key, so never refetch them on
    // focus/mount/reconnect. Error and timed-out Pending results hold no data and still refetch.
    staleTime: Infinity,
    // Only the Pending poll retries here; transient transport failures are retried in http.post.
    retry: retryPendingThumbnail,
    queryFn: async (): Promise<ResolvedThumbnail> => {
      const resolved = await resolveThumbnail({
        type,
        targetId,
        size,
        format,
        version,
        headShape,
        includeBackground,
        includeProfileFrame,
      });
      if (resolved.state === "Pending") {
        // eslint-disable-next-line no-restricted-syntax -- react-query signals "retry" only via a throw
        throw THUMBNAIL_PENDING;
      }
      if (prefetch) {
        return { ...resolved, prefetched: true };
      }
      if (shouldSampleMeasurement()) {
        logMeasurement("ThumbnailStatusCountWebapp", {
          Status: resolved.state,
          ThumbnailType: metricThumbnailType(type),
        });
      }
      return resolved;
    },
  };
}

/**
 * The part of a react-query 4 or 5 `QueryClient` a prefetch needs. Structural so hosts on either
 * peer version type-check.
 */
export type Thumbnail2dPrefetchClient = {
  prefetchQuery: (options: Thumbnail2dQueryOptions) => Promise<void>;
};

/**
 * Resolves a 2D thumbnail into `queryClient` ahead of render. Ids prefetched in the same tick
 * share one `/v1/batch` request, and a `Thumbnail2d` mounted later for the same params reads the
 * cached URL instead of starting its own request. Never rejects.
 *
 * An unobserved prefetch stays cached for react-query's default 5 minutes. A surface that needs
 * icons warm for longer would need a cache-time parameter added here (`cacheTime` on v4, `gcTime`
 * on v5).
 */
export function prefetchThumbnail2d(
  queryClient: Thumbnail2dPrefetchClient,
  params: Thumbnail2dQueryParams,
): Promise<void> {
  return queryClient.prefetchQuery(getThumbnail2dQueryOptions(params, { prefetch: true }));
}
