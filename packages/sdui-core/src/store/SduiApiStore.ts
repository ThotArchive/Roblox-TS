import { batch, signal, type Signal } from "@preact/signals-core";
import { window as browserWindow } from "@rbx/core-lib/browser";
import type { Url } from "@rbx/core-lib/url";
import type {
  ApiRequestConfig,
  CacheEntry,
  SduiAnalyticsReporter,
  SduiApiResponse,
  SduiApiStore,
  SduiBuilder,
  SduiComponentConfig,
  SduiDataBinder,
  SduiErrorReporter,
  SduiFetchReason,
  SduiPageContext,
  SduiPostBody,
  SduiPostConfig,
  SduiTargetedRefreshInput,
  SduiTargetedRefreshResult,
  SduiTargetedRefreshUnavailableReason,
  SduiTemplateStore,
} from "../types";
import { CacheStatus } from "../types";
import {
  handleSduiApiResponse,
  parseHydrationData,
  parseLocalizedLiterals,
  parsePageEntries,
  parseTemplateEntries,
} from "./responseParser";
import { reportError, SduiErrorName } from "../errors";
import { isFirstPageLoad } from "../performance/pageLoadEmit";
import type { SduiLoadTimerRegistry } from "../performance/SduiLoadTimerRegistry";
import type { SduiLoadTimer } from "../types/performance";
import { getConfigKey, getRequestIdentity, pickRootConfig } from "../utils/apiStoreHelper";
import { toError } from "../utils/error";
import { getSduiQueryClient } from "../query/sduiQueryClient";
import type { SduiClientHintHandlerRegistry } from "../registry/SduiClientHintHandlerRegistry";
import { mergePaginatedSduiResponse } from "./mergeSduiResponse";
import { processClientHints } from "./processClientHints";
import { createSduiRequestExecutor } from "./SduiRequestExecutor";
import { createSduiRequestQueue, type IsCurrentRequest } from "./SduiRequestQueue";
import {
  buildCompletedTargetedRefreshResult,
  buildTargetedRefreshPatches,
  mergeTargetedResponse,
  prepareTargetedRefreshInputs,
  resolveTargetedRefreshTargets,
  TargetedRefreshError,
  type InvalidTargetedRefreshTarget,
  type ResolvedTargetedRefreshTarget,
} from "./targetedRefresh";

// ─── Public Types ───

export interface SduiApiStoreDeps {
  templateStore: SduiTemplateStore;
  dataBinder: SduiDataBinder;
  builder: SduiBuilder;
  errorReporter: SduiErrorReporter;
  analyticsReporter: SduiAnalyticsReporter;
  loadTimerRegistry: SduiLoadTimerRegistry;
  pageContext: SduiPageContext;
  /** Handlers for template `clientHints`. When omitted, hints are ignored. */
  clientHintHandlerRegistry?: SduiClientHintHandlerRegistry;
}

export type SduiApplyResponseOptions = {
  shouldDeferCacheSettling?: boolean;
  shouldMergeStreamingResponse?: boolean;
  streamingInputIdentifiers?: Set<string>;
};

const EMPTY_CACHE_ENTRY: CacheEntry = {
  configs: new Map(),
  status: CacheStatus.Idle,
  loadMoreStatus: { status: CacheStatus.Idle },
};

/**
 * The `unavailable` reasons that mean the surface is wired wrong and can never
 * complete a targeted refresh, so they are worth reporting. `cachedResponseMissing`
 * is absent because refreshing before the initial page load lands is a race, not
 * a defect.
 */
const TARGETED_REFRESH_DEFECT_REASONS = {
  baseConfigMissing: "no base request config is cached for this surface",
  targetedRefreshUrlMissing: "the request config does not provide buildTargetedRefreshUrl",
} as const satisfies Partial<Record<SduiTargetedRefreshUnavailableReason, string>>;

const setLoading = (previous: CacheEntry): CacheEntry => ({
  ...previous,
  status: CacheStatus.Loading,
  loadMoreStatus: { status: CacheStatus.Idle },
});

const setError =
  (error: unknown) =>
  (previous: CacheEntry): CacheEntry => ({
    ...previous,
    status: CacheStatus.Error,
    error: toError(error),
  });

const setLoadingMore = (previous: CacheEntry): CacheEntry => ({
  ...previous,
  loadMoreStatus: { status: CacheStatus.Loading },
});

const clearLoadingMore = (previous: CacheEntry): CacheEntry => ({
  ...previous,
  loadMoreStatus: { status: CacheStatus.Loaded },
});

const setLoadMoreError =
  (error: unknown) =>
  (previous: CacheEntry): CacheEntry => ({
    ...previous,
    loadMoreStatus: { status: CacheStatus.Error, error: toError(error) },
  });

type StoredRequestConfig = Omit<ApiRequestConfig, "signal" | "isPaginated" | "startSource">;

type SduiFetchOutcome<TResult> =
  | { status: "applied"; result: TResult }
  | { status: "failed"; error: Error }
  | { status: "canceled" };

type CacheStatePolicy = "update" | "preserve" | "paginate";

function unavailableTargetedRefresh(
  reason: Extract<SduiTargetedRefreshResult, { status: "unavailable" }>["reason"],
  targets: readonly SduiTargetedRefreshInput[],
): SduiTargetedRefreshResult {
  return { status: "unavailable", reason, targets };
}

function toStoredRequestConfig(requestConfig: ApiRequestConfig): StoredRequestConfig {
  const storedConfig = { ...requestConfig };
  delete storedConfig.signal;
  delete storedConfig.isPaginated;
  delete storedConfig.startSource;
  return storedConfig;
}

/**
 * Outcome of rebuilding the POST body for a request derived from the stored
 * base config (load-more pagination or targeted refresh).
 *
 * GET surfaces need no rebuild — the URL is the request. When the body builder
 * returns nothing, the original POST body is kept: the next page or targets may
 * already be on the URL as query params.
 */
type PostBodyRebuild = { kind: "get" } | { kind: "post"; postConfig: SduiPostConfig };

function rebuildPostBody(
  baseConfig: StoredRequestConfig,
  buildBody: () => SduiPostBody | undefined,
  bodyKeySuffix: string,
): PostBodyRebuild {
  const { postConfig } = baseConfig;
  if (!postConfig) return { kind: "get" };
  const body = buildBody();
  if (body === undefined) return { kind: "post", postConfig };
  return {
    kind: "post",
    postConfig: { ...postConfig, body, bodyKey: `${postConfig.bodyKey}#${bodyKeySuffix}` },
  };
}

// ─── Factory ───

/**
 * A targeted refresh may include entries it does not apply. Hints run on the entries that were
 * written, using the patched input data, so a dropped entry does not start thumbnail lookups.
 */
function responseWithPatchedEntries(
  response: SduiApiResponse,
  patchedInputData: ReadonlyMap<string, Record<string, unknown>>,
): SduiApiResponse | undefined {
  if (patchedInputData.size === 0) return undefined;
  const pageEntries: SduiApiResponse["pageEntries"] = [];
  for (const entry of response.pageEntries) {
    const inputData = patchedInputData.get(entry.pageEntry.identifier);
    if (!inputData) continue;
    pageEntries.push({ ...entry, inputData });
  }
  if (pageEntries.length === 0) return undefined;
  return { ...response, pageEntries };
}

export function createSduiApiStore(deps: SduiApiStoreDeps): SduiApiStore {
  // ─── Internal state ───

  // Per-surface cache entry (resolved config objects, response, status, nextPageUrl), keyed by
  // page identifier.
  const cacheSignals = new Map<string, Signal<CacheEntry | undefined>>();
  const inputDataSignals = new Map<
    string,
    Map<string, Signal<Record<string, unknown> | undefined>>
  >();
  const requestQueue = createSduiRequestQueue();
  // Stores only the *base* (non-paginated) request config per key. Paginated
  // and refresh fetches derive their URL/flags from this and never overwrite it.
  const baseRequestConfigs = new Map<string, StoredRequestConfig>();
  const { analyticsReporter, loadTimerRegistry } = deps;
  const executeSduiRequest = createSduiRequestExecutor({
    analyticsReporter,
    errorReporter: deps.errorReporter,
    pageContext: deps.pageContext,
  });

  function resetPageLoadTimer(requestConfig: ApiRequestConfig): SduiLoadTimer {
    return loadTimerRegistry.reset(getConfigKey(requestConfig), {
      pageContext: deps.pageContext,
    });
  }

  function createRequestLoadTimer(requestConfig: ApiRequestConfig): SduiLoadTimer {
    const configKey = getConfigKey(requestConfig);
    const startSource = requestConfig.startSource ?? "initial";
    const shouldRegisterPageTimer =
      isFirstPageLoad(startSource) && loadTimerRegistry.get(configKey) == null;
    const loadTimer = shouldRegisterPageTimer
      ? resetPageLoadTimer(requestConfig)
      : loadTimerRegistry.createDetached(configKey, { pageContext: deps.pageContext });
    // A later initial fetch for the same page is request telemetry, not a
    // second page load. Start its detached timer as refresh so it does not wait
    // for a paint that belongs to the registered page timer.
    const timerStartSource =
      shouldRegisterPageTimer || !isFirstPageLoad(startSource) ? startSource : "refresh";
    loadTimer.start(timerStartSource);
    return loadTimer;
  }

  // ─── Signal accessors ───

  function getOrCreateCacheSignal(configKey: string): Signal<CacheEntry | undefined> {
    let cacheSignal = cacheSignals.get(configKey);
    if (!cacheSignal) {
      cacheSignal = signal<CacheEntry | undefined>(undefined);
      cacheSignals.set(configKey, cacheSignal);
    }
    return cacheSignal;
  }

  /**
   * Single point of access for config-scoped input-data signals. Lazily
   * creates the config map and identifier signal.
   */
  function getOrCreateInputDataSignal(
    configKey: string,
    identifier: string,
  ): Signal<Record<string, unknown> | undefined> {
    let configInputDataSignals = inputDataSignals.get(configKey);
    if (!configInputDataSignals) {
      configInputDataSignals = new Map();
      inputDataSignals.set(configKey, configInputDataSignals);
    }

    let inputDataSignal = configInputDataSignals.get(identifier);
    if (!inputDataSignal) {
      inputDataSignal = signal<Record<string, unknown> | undefined>(undefined);
      configInputDataSignals.set(identifier, inputDataSignal);
    }
    return inputDataSignal;
  }

  // ─── Cache mutators ───

  function updateCache(configKey: string, updater: (previous: CacheEntry) => CacheEntry): void {
    const cacheSignal = getOrCreateCacheSignal(configKey);
    cacheSignal.value = updater(cacheSignal.peek() ?? EMPTY_CACHE_ENTRY);
  }

  // ─── Response application ───

  /**
   * Client hints start client-side work (such as image prefetches) for the rows a response
   * delivers. They run in the browser only: a server render has no client cache to warm.
   */
  function runClientHints(response: SduiApiResponse): void {
    const { clientHintHandlerRegistry } = deps;
    if (!clientHintHandlerRegistry || !browserWindow) return;
    processClientHints(response, {
      templateStore: deps.templateStore,
      handlerRegistry: clientHintHandlerRegistry,
      context: { queryClient: getSduiQueryClient(), pageContext: deps.pageContext },
      errorReporter: deps.errorReporter,
    });
  }

  function applyResponse(
    response: SduiApiResponse,
    requestConfig: ApiRequestConfig,
    loadTimer: SduiLoadTimer,
    options?: SduiApplyResponseOptions,
  ): void {
    const {
      shouldDeferCacheSettling = false,
      shouldMergeStreamingResponse: mergeStreamingResponse = false,
      streamingInputIdentifiers,
    } = options ?? {};
    const configKey = getConfigKey(requestConfig);
    const paginateResponse = requestConfig.isPaginated === true;
    const enableStreaming = requestConfig.enableStreaming === true;
    // For now, the ability to set `merge=true` is not available in
    // `ApiRequestConfig`, and it is derived internally when these
    // conditions are met.
    const enableInternalMerge = paginateResponse || mergeStreamingResponse;

    batch(() => {
      const newlyBuiltEntries = handleSduiApiResponse(response, {
        templateStore: deps.templateStore,
        dataBinder: deps.dataBinder,
        builder: deps.builder,
        configKey,
        scope: requestConfig.surfaceKey,
        pageContext: deps.pageContext,
        errorReporter: deps.errorReporter,
        paginateResponse,
        enableStreaming: mergeStreamingResponse,
        streamingInputIdentifiers,
        mergeStrategy: requestConfig.mergeStrategy,
        getInputDataSignal: identifier => getOrCreateInputDataSignal(configKey, identifier),
        hasComponentConfig: identifier =>
          getOrCreateCacheSignal(configKey).peek()?.configs.has(identifier) === true,
        parseHydrationData,
        parseTemplateEntries,
        parsePageEntries,
        loadTimer,
      });

      if (
        !enableInternalMerge &&
        !enableStreaming &&
        newlyBuiltEntries.length === 0 &&
        requestConfig.allowNoConfigsBuilt !== true
      ) {
        reportError(
          SduiErrorName.NoComponentConfigsBuilt,
          `No configs built when handling response for ${configKey}`,
          deps.pageContext,
          { name: configKey },
          deps.errorReporter,
        );
      }

      const isEmpty = response.pageEntries.length === 0;
      const shouldClear =
        !enableInternalMerge && isEmpty && requestConfig.clearOnEmptyResponse === true;

      updateCache(configKey, previous => {
        let cachedResponse = response;
        if (enableInternalMerge) {
          cachedResponse = mergePaginatedSduiResponse(
            previous.response,
            response,
            requestConfig.mergeStrategy,
          );
        } else if (!shouldClear && isEmpty && previous.response) {
          cachedResponse = previous.response;
        }
        const nextPageUrl = requestConfig.buildNextPageUrl?.(cachedResponse);
        // Fast path: paginated response that produced no new builds.
        if (paginateResponse && newlyBuiltEntries.length === 0) {
          return {
            ...previous,
            response: cachedResponse,
            status: "loaded",
            error: undefined,
            nextPageUrl,
            dataUpdatedTimestamp: Date.now(),
          };
        }

        const shouldPreserveEntries = enableInternalMerge || (!shouldClear && isEmpty);
        const configs = shouldPreserveEntries
          ? new Map(previous.configs)
          : new Map<string, SduiComponentConfig>();
        for (const entry of newlyBuiltEntries) {
          configs.set(entry.identifier, entry.config);
        }
        return {
          ...previous,
          response: cachedResponse,
          configs,
          status: shouldDeferCacheSettling ? previous.status : "loaded",
          error: undefined,
          nextPageUrl,
          dataUpdatedTimestamp: shouldDeferCacheSettling
            ? previous.dataUpdatedTimestamp
            : Date.now(),
        };
      });
    });
    runClientHints(response);
  }

  function reportTargetedRefreshDiagnostics(
    configKey: string,
    {
      invalidTargets = [],
      missingTargets = [],
      unexpectedPageEntryIdentifiers = [],
    }: {
      invalidTargets?: readonly InvalidTargetedRefreshTarget[];
      missingTargets?: readonly SduiTargetedRefreshInput[];
      unexpectedPageEntryIdentifiers?: readonly string[];
    },
  ): void {
    const report = (name: SduiErrorName, message: string, bindingPath: string) => {
      reportError(
        name,
        message,
        deps.pageContext,
        { name: configKey, bindingPath },
        deps.errorReporter,
      );
    };
    for (const { target, reason } of invalidTargets) {
      report(SduiErrorName.TargetedRefreshInvalidTarget, reason, target.identifierPath.join(" > "));
    }
    for (const target of missingTargets) {
      const bindingPath = target.identifierPath.join(" > ");
      report(
        SduiErrorName.TargetedRefreshMissingTarget,
        `Targeted refresh response does not contain target "${bindingPath}"`,
        bindingPath,
      );
    }
    for (const identifier of unexpectedPageEntryIdentifiers) {
      report(
        SduiErrorName.TargetedRefreshUnexpectedPageEntry,
        `Targeted refresh response contains unrequested page entry "${identifier}"`,
        identifier,
      );
    }
  }

  function reportUnavailableTargetedRefresh(
    configKey: string,
    reason: keyof typeof TARGETED_REFRESH_DEFECT_REASONS,
    targets: readonly SduiTargetedRefreshInput[],
  ): SduiTargetedRefreshResult {
    reportError(
      SduiErrorName.TargetedRefreshUnavailable,
      `Targeted refresh unavailable: ${TARGETED_REFRESH_DEFECT_REASONS[reason]}`,
      deps.pageContext,
      {
        name: configKey,
        bindingPath: targets.map(({ identifierPath }) => identifierPath.join(" > ")).join(", "),
      },
      deps.errorReporter,
    );
    return unavailableTargetedRefresh(reason, targets);
  }

  function applyTargetedResponse(
    response: SduiApiResponse,
    requestConfig: ApiRequestConfig,
    targets: readonly SduiTargetedRefreshInput[],
    validatedTargets: readonly ResolvedTargetedRefreshTarget[],
    initialInvalidTargets: readonly InvalidTargetedRefreshTarget[],
    loadTimer: SduiLoadTimer,
  ): SduiTargetedRefreshResult {
    const configKey = getConfigKey(requestConfig);
    const currentCachedResponse = getOrCreateCacheSignal(configKey).peek()?.response;
    if (!currentCachedResponse) {
      return unavailableTargetedRefresh("cachedResponseMissing", targets);
    }

    const currentTargetResolution = resolveTargetedRefreshTargets(
      currentCachedResponse,
      validatedTargets.map(({ target }) => target),
      identifier => getOrCreateInputDataSignal(configKey, identifier).peek(),
      validatedTargets,
    );
    reportTargetedRefreshDiagnostics(configKey, {
      invalidTargets: currentTargetResolution.invalidTargets,
    });
    const invalidTargets = [...initialInvalidTargets, ...currentTargetResolution.invalidTargets];
    if (currentTargetResolution.validTargets.length === 0) {
      return buildCompletedTargetedRefreshResult(targets, invalidTargets);
    }

    const validTargets = currentTargetResolution.validTargets.map(({ target }) => target);
    const result = buildTargetedRefreshPatches(
      response,
      currentTargetResolution.pageEntries,
      validTargets,
    );
    reportTargetedRefreshDiagnostics(configKey, result);

    const mergedResponse = mergeTargetedResponse(
      currentCachedResponse,
      response,
      result.patchedInputData,
    );
    const patchedIdentifiers = new Set(result.patchedInputData.keys());
    // Rebuild only when the root RCT changes; otherwise the existing config reacts to its
    // updated input-data signal.
    const changedRootEntries = mergedResponse.pageEntries.filter(entry => {
      const { identifier } = entry.pageEntry;
      return (
        patchedIdentifiers.has(identifier) &&
        currentTargetResolution.pageEntries.get(identifier)?.pageEntry.robloxComponent !==
          entry.pageEntry.robloxComponent
      );
    });
    batch(() => {
      const templateSnapshot = deps.templateStore.snapshot();
      const previousInputData = new Map<string, Record<string, unknown> | undefined>();
      let rebuiltEntries: ReturnType<typeof parsePageEntries> = [];

      try {
        parseTemplateEntries(response.templates, deps.templateStore);
        for (const [identifier, inputData] of result.patchedInputData) {
          const inputDataSignal = getOrCreateInputDataSignal(configKey, identifier);
          previousInputData.set(identifier, inputDataSignal.peek());
          inputDataSignal.value = inputData;
        }

        loadTimer.logConfigBuildBegin();
        try {
          rebuiltEntries = parsePageEntries(changedRootEntries, {
            templateStore: deps.templateStore,
            builder: deps.builder,
            configKey,
            scope: requestConfig.surfaceKey,
            pageContext: deps.pageContext,
            errorReporter: deps.errorReporter,
            paginateResponse: false,
            // TODO: Support streaming a targetted refresh
            enableStreaming: false,
            getInputDataSignal: identifier => getOrCreateInputDataSignal(configKey, identifier),
          });
        } finally {
          loadTimer.logConfigBuildEnd();
        }

        if (rebuiltEntries.length !== changedRootEntries.length) {
          throw new TargetedRefreshError(
            "Targeted refresh failed to rebuild a changed root component",
          );
        }
      } catch (error) {
        for (const [identifier, inputData] of previousInputData) {
          getOrCreateInputDataSignal(configKey, identifier).value = inputData;
        }
        deps.templateStore.restore(templateSnapshot);
        throw error;
      }

      loadTimer.logResponseDataStoreUpdateBegin();
      parseHydrationData(response.hydrationData, deps.dataBinder);
      parseLocalizedLiterals(response.localizedLiterals, deps.dataBinder);
      loadTimer.logResponseDataStoreUpdateEnd();

      updateCache(configKey, previous => {
        const configs = new Map(previous.configs);
        for (const entry of rebuiltEntries) {
          configs.set(entry.identifier, entry.config);
        }
        return {
          ...previous,
          response: mergedResponse,
          configs,
          status: "loaded",
          error: undefined,
          nextPageUrl: requestConfig.buildNextPageUrl?.(mergedResponse),
          dataUpdatedTimestamp:
            patchedIdentifiers.size > 0 ? Date.now() : previous.dataUpdatedTimestamp,
        };
      });
    });
    const hintsResponse = responseWithPatchedEntries(response, result.patchedInputData);
    if (hintsResponse) runClientHints(hintsResponse);

    return buildCompletedTargetedRefreshResult(
      targets,
      invalidTargets,
      result.missingTargets,
      result.unexpectedPageEntryIdentifiers,
    );
  }

  async function runFetch<TResult>(
    requestConfig: ApiRequestConfig,
    url: Url,
    isRequestCurrent: IsCurrentRequest,
    invalidationSignal: AbortSignal,
    applyDecodedResponse: (
      response: SduiApiResponse,
      requestConfig: ApiRequestConfig,
      loadTimer: SduiLoadTimer,
      options: SduiApplyResponseOptions,
    ) => TResult,
    cacheStatePolicy: CacheStatePolicy = "update",
  ): Promise<SduiFetchOutcome<TResult>> {
    const configKey = getConfigKey(requestConfig);
    const startSource: SduiFetchReason = requestConfig.startSource ?? "initial";
    const loadTimer = createRequestLoadTimer(requestConfig);

    loadTimer.logUiRequestQueued();
    if (cacheStatePolicy === "update") {
      updateCache(configKey, setLoading);
    } else if (cacheStatePolicy === "paginate") {
      updateCache(configKey, setLoadingMore);
    }

    try {
      const responses = executeSduiRequest(requestConfig, url, {
        loadTimer,
        isRequestCurrent,
        reportPageAnalytics: true,
        invalidationSignal,
      });
      // TODO: The returned result is mainly used for targeted refresh which is
      // not supported for streaming yet. In the streaming case, there can be
      // multiple results
      let result!: TResult;
      const shouldDeferCacheSettling = requestConfig.enableStreaming;
      let isFirstResponse = true;
      let streamingInputIdentifiers: Set<string> | undefined;
      for await (const decodedResponse of responses) {
        if (!isRequestCurrent()) {
          return { status: "canceled" };
        }

        // A content-first stream replaces prior-request input once per identifier.
        // Hydration-first streams retain their existing cross-request merge behavior.
        if (
          isFirstResponse &&
          requestConfig.enableStreaming === true &&
          requestConfig.isPaginated !== true &&
          decodedResponse.pageEntries.length > 0
        ) {
          streamingInputIdentifiers = new Set();
        }
        result = applyDecodedResponse(decodedResponse, requestConfig, loadTimer, {
          shouldDeferCacheSettling,
          shouldMergeStreamingResponse: requestConfig.enableStreaming === true && !isFirstResponse,
          streamingInputIdentifiers,
        });
        isFirstResponse = false;
      }
      if (shouldDeferCacheSettling) {
        updateCache(configKey, previous => ({
          ...previous,
          status: CacheStatus.Loaded,
          error: undefined,
          dataUpdatedTimestamp: Date.now(),
        }));
      }
      if (cacheStatePolicy === "paginate") {
        updateCache(configKey, clearLoadingMore);
      }
      if (startSource === "initial") {
        loadTimer.finish();
      } else {
        loadTimer.logRefreshComplete();
      }
      return { status: "applied", result };
    } catch (error) {
      if (!isRequestCurrent()) {
        return { status: "canceled" };
      }
      loadTimer.updateRequestStatus("FailedToLoad");
      loadTimer.finish();
      if (cacheStatePolicy === "update") {
        updateCache(configKey, setError(error));
      } else if (cacheStatePolicy === "paginate") {
        updateCache(configKey, setLoadMoreError(error));
      }
      return { status: "failed", error: toError(error) };
    }
  }

  // ─── Public API ───

  return {
    async fetchIfNeeded(requestConfig, forceRefresh = false) {
      const configKey = getConfigKey(requestConfig);
      const requestIdentity = getRequestIdentity(requestConfig);

      await requestQueue.enqueue(
        configKey,
        async (isRequestCurrent, invalidationSignal) => {
          // Cache validation belongs inside the queue so no later operation can
          // append between the check and this request. The cached request is read
          // here for the same reason: an earlier queued fetch may have replaced
          // it, and a caller whose URL or POST body differs must issue its own
          // request rather than accept the previous request's data.
          const cachedBaseConfig = baseRequestConfigs.get(configKey);
          const isSameRequestAsCached =
            cachedBaseConfig !== undefined &&
            getRequestIdentity(cachedBaseConfig) === requestIdentity;
          if (
            !forceRefresh &&
            isSameRequestAsCached &&
            this.getData(configKey)?.status === "loaded"
          ) {
            return;
          }

          // Persist only accepted base requests. Invocation-scoped fields are
          // stripped so an old caller cannot poison later refresh/pagination.
          if (
            !requestConfig.isPaginated &&
            (requestConfig.startSource ?? "initial") === "initial"
          ) {
            baseRequestConfigs.set(configKey, toStoredRequestConfig(requestConfig));
          }

          await runFetch(
            requestConfig,
            requestConfig.url,
            isRequestCurrent,
            invalidationSignal,
            applyResponse,
          );
        },
        { signal: requestConfig.signal },
      );
    },

    getData(configKey) {
      return getOrCreateCacheSignal(configKey).peek();
    },

    getRootConfig(configKey, identifier) {
      return pickRootConfig(this.getData(configKey), identifier);
    },

    getTitle(configKey, identifier) {
      const entry = this.getData(configKey);
      if (!entry?.response) return undefined;

      const titlesByIdentifier = new Map<string, string>();
      for (const { pageEntry } of entry.response.pageEntries) {
        if (entry.configs.has(pageEntry.identifier) && pageEntry.title) {
          titlesByIdentifier.set(pageEntry.identifier, pageEntry.title);
        }
      }

      if (identifier) return titlesByIdentifier.get(identifier);
      return titlesByIdentifier.values().next().value;
    },

    getStatus(configKey) {
      return this.getData(configKey)?.status ?? "idle";
    },

    getDataUpdatedTimestamp(configKey) {
      return this.getData(configKey)?.dataUpdatedTimestamp;
    },

    async loadMoreFromApi(configKey) {
      await requestQueue.enqueue(
        configKey,
        async (isRequestCurrent, invalidationSignal) => {
          const baseConfig = baseRequestConfigs.get(configKey);
          const entry = this.getData(configKey);
          if (!baseConfig || !entry?.nextPageUrl) return;

          const nextUrl =
            baseConfig.buildNextPageUrl && entry.response
              ? baseConfig.buildNextPageUrl(entry.response)
              : entry.nextPageUrl;
          if (!nextUrl) return;

          // Optional: rebuild the POST body when the cursor lives there. If the
          // builder is absent or returns nothing, keep the original body and
          // POST to nextUrl (pagination may be query params on the URL).
          const rebuild = rebuildPostBody(
            baseConfig,
            () => (entry.response ? baseConfig.buildNextPageBody?.(entry.response) : undefined),
            nextUrl.href,
          );

          await runFetch(
            {
              ...baseConfig,
              ...(rebuild.kind === "post" ? { postConfig: rebuild.postConfig } : {}),
              url: nextUrl,
              isPaginated: true,
              startSource: "loadMore",
            },
            nextUrl,
            isRequestCurrent,
            invalidationSignal,
            applyResponse,
            "paginate",
          );
        },
        { dedupeKey: "pagination" },
      );
    },

    async refreshFromApi(configKey) {
      if (!baseRequestConfigs.has(configKey)) return;

      await requestQueue.enqueue(
        configKey,
        async (isRequestCurrent, invalidationSignal) => {
          const baseConfig = baseRequestConfigs.get(configKey);
          if (!baseConfig) return;
          const refreshUrl = baseConfig.buildRefreshUrl?.() ?? baseConfig.url;
          await runFetch(
            {
              ...baseConfig,
              url: refreshUrl,
              isPaginated: false,
              startSource: "refresh",
            },
            refreshUrl,
            isRequestCurrent,
            invalidationSignal,
            applyResponse,
          );
        },
        { dedupeKey: "refresh" },
      );
    },

    async refreshTargetFromApi(configKey, inputs) {
      const { inputs: targets, requestIdentity } = prepareTargetedRefreshInputs(inputs);
      let refreshResult: SduiTargetedRefreshResult = {
        status: "canceled",
        targets,
      };

      try {
        await requestQueue.enqueue(
          configKey,
          async (isRequestCurrent, invalidationSignal) => {
            const baseConfig = baseRequestConfigs.get(configKey);
            if (!baseConfig) {
              refreshResult = reportUnavailableTargetedRefresh(
                configKey,
                "baseConfigMissing",
                targets,
              );
              return;
            }

            const cachedResponse = getOrCreateCacheSignal(configKey).peek()?.response;
            if (!cachedResponse) {
              refreshResult = unavailableTargetedRefresh("cachedResponseMissing", targets);
              return;
            }

            // Capture current target values for the post-request consistency check.
            const initialTargetResolution = resolveTargetedRefreshTargets(
              cachedResponse,
              targets,
              identifier => getOrCreateInputDataSignal(configKey, identifier).peek(),
            );
            reportTargetedRefreshDiagnostics(configKey, {
              invalidTargets: initialTargetResolution.invalidTargets,
            });
            if (initialTargetResolution.validTargets.length === 0) {
              refreshResult = buildCompletedTargetedRefreshResult(
                targets,
                initialTargetResolution.invalidTargets,
              );
              return;
            }

            const validTargets = initialTargetResolution.validTargets.map(({ target }) => target);
            const targetedRefreshUrl = baseConfig.buildTargetedRefreshUrl?.(validTargets);
            if (!targetedRefreshUrl) {
              refreshResult = reportUnavailableTargetedRefresh(
                configKey,
                "targetedRefreshUrlMissing",
                targets,
              );
              return;
            }

            // Optional: rebuild the POST body when the targets live there. If the
            // builder is absent or returns nothing, keep the original body and
            // POST to targetedRefreshUrl (targets may be query params on the URL).
            const rebuild = rebuildPostBody(
              baseConfig,
              () => baseConfig.buildTargetedRefreshBody?.(validTargets),
              targetedRefreshUrl.href,
            );

            const requestConfig: ApiRequestConfig = {
              ...baseConfig,
              ...(rebuild.kind === "post" ? { postConfig: rebuild.postConfig } : {}),
              url: targetedRefreshUrl,
              isPaginated: false,
              startSource: "refresh",
            };
            const fetchOutcome = await runFetch(
              requestConfig,
              targetedRefreshUrl,
              isRequestCurrent,
              invalidationSignal,
              (response, config, loadTimer) =>
                applyTargetedResponse(
                  response,
                  config,
                  targets,
                  initialTargetResolution.validTargets,
                  initialTargetResolution.invalidTargets,
                  loadTimer,
                ),
              "preserve",
            );

            if (fetchOutcome.status === "failed") {
              refreshResult = {
                status: "failed",
                error: fetchOutcome.error,
                targets,
              };
            } else if (fetchOutcome.status === "canceled") {
              refreshResult = { status: "canceled", targets };
            } else {
              refreshResult = fetchOutcome.result;
            }
          },
          { replacementKey: requestIdentity },
        );
      } catch (error) {
        refreshResult = {
          status: "failed",
          error: toError(error),
          targets,
        };
      }
      return refreshResult;
    },

    isInFlight(configKey) {
      return requestQueue.isInFlight(configKey);
    },

    getCacheSignal(configKey) {
      return getOrCreateCacheSignal(configKey);
    },

    getInputDataSignal(configKey, identifier) {
      return getOrCreateInputDataSignal(configKey, identifier);
    },

    seedFromResponse(response, requestConfig) {
      const configKey = getConfigKey(requestConfig);
      requestQueue.invalidate(configKey);
      baseRequestConfigs.set(configKey, toStoredRequestConfig(requestConfig));
      // No network request runs for seeded data, so start a timer here.
      const loadTimer = resetPageLoadTimer(requestConfig);
      loadTimer.start("seed");
      loadTimer.updateRequestStatus("LoadedFromNetwork");
      // SSR seed is non-paginated for now; force the flag off and don't rely on derived configs.
      applyResponse(response, { ...requestConfig, isPaginated: false }, loadTimer);
      loadTimer.finish();
    },

    clear(configKey) {
      if (configKey) {
        const cacheSignal = cacheSignals.get(configKey);
        batch(() => {
          requestQueue.invalidate(configKey);
          inputDataSignals.delete(configKey);
          if (cacheSignal) cacheSignal.value = undefined;
          baseRequestConfigs.delete(configKey);
          loadTimerRegistry.clear(configKey);
        });
        return;
      }
      batch(() => {
        for (const cacheSignal of cacheSignals.values()) {
          cacheSignal.value = undefined;
        }
        inputDataSignals.clear();
        baseRequestConfigs.clear();
        requestQueue.invalidate();
        loadTimerRegistry.clear();
      });
    },

    dismissEntry(title) {
      const affectedConfigKeys: string[] = [];
      if (!title) return affectedConfigKeys;

      batch(() => {
        for (const [configKey, cacheSignal] of cacheSignals) {
          const entry = cacheSignal.peek();
          const pageEntries = entry?.response?.pageEntries;
          if (!entry?.response || !pageEntries) continue;

          const dismissed = new Set(
            pageEntries
              .filter(({ pageEntry }) => pageEntry.category && pageEntry.title === title)
              .map(({ pageEntry }) => pageEntry.identifier),
          );
          if (dismissed.size === 0) continue;

          const configs = new Map(entry.configs);
          for (const identifier of dismissed) {
            configs.delete(identifier);
          }

          cacheSignal.value = {
            ...entry,
            configs,
            response: {
              ...entry.response,
              pageEntries: pageEntries.filter(
                ({ pageEntry }) => !dismissed.has(pageEntry.identifier),
              ),
            },
          };
          affectedConfigKeys.push(configKey);
        }
      });

      return affectedConfigKeys;
    },
  };
}
