import * as http from "@rbx/core-lib/http";
import type { RequestOptions } from "@rbx/core-lib/http";
import type { JsonSerializable } from "@rbx/core-lib/json";
import { Url } from "@rbx/core-lib/url";

/**
 * All of chat's HTTP requests go through here, on both .NET and Next.js. It resolves with the
 * response body and rejects with the `{ response: { status, data } }` error shape the chat error
 * handlers read.
 *
 * On .NET, `@rbx/core-lib/http` is the page's shared copy, with the CSRF, bound-auth and challenge
 * handling that coreUtilities sets up.
 */
export type TChatUrlConfig = {
  url: string;
  withCredentials?: boolean;
  retryable?: boolean;
  /** Send no-cache request headers so the response isn't served from an HTTP cache. */
  noCache?: boolean;
};

export type TChatHttpTransport = {
  get: <T>(config: TChatUrlConfig, params?: object) => Promise<T>;
  post: <T>(config: TChatUrlConfig, data?: object) => Promise<T>;
};

// True only on Next.js, which inlines this at build time.
const isNextJs = (): boolean => process.env.NEXT_PUBLIC_IS_NEXTJS === "true";

const buildUrl = (config: TChatUrlConfig, params?: object): Url => {
  const url = Url.parse(config.url).getOrThrow();
  if (!params) {
    return url;
  }
  return url.withSearchParams(
    Object.entries(params)
      .filter(([, value]) => value != null)
      .map(([key, value]) => [key, String(value)] as const),
  );
};

// Turns the config flags into core-lib request options:
// - withCredentials: send cookies (chat's APIs are on other subdomains).
// - retryable: retry failed requests, on Next.js only. On .NET the Axios client never retried, and
//   React Query already retries these queries.
// - includeBodyOnError, always: keep an error response's body, so normalizeError can read the
//   server's error code (e.g. TextTooLong).
const buildOptions = (config: TChatUrlConfig): RequestOptions => ({
  includeBodyOnError: true,
  ...(config.withCredentials ? { credentials: "include" as const } : {}),
  ...(config.retryable && isNextJs() ? { retry: http.defaultBrowserRetryDelay } : {}),
  ...(config.noCache
    ? { headers: { "Cache-Control": "no-cache, no-store, must-revalidate", Pragma: "no-cache" } }
    : {}),
});

/**
 * The error chat's request functions reject with. chatSendFailure.ts and useSendMessage.ts read
 * `error.response.status` and `error.response.data.errors[0]`.
 */
class ChatHttpTransportError extends Error {
  constructor(
    readonly response: { status: number; data: unknown },
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/**
 * Turns a core-lib HttpError into ChatHttpTransportError. core-lib gives the error body as text, so
 * this parses it as JSON when it can and keeps the text otherwise. Other errors (network, abort,
 * interceptor) pass through unchanged.
 */
const normalizeError = (error: unknown): Error => {
  if (error instanceof http.HttpError) {
    const { status, body } = error.response;
    let data: unknown = body;
    if (typeof body === "string") {
      try {
        data = JSON.parse(body);
      } catch {
        data = body;
      }
    }
    return new ChatHttpTransportError({ status, data }, error.message, { cause: error });
  }
  return error instanceof Error ? error : new Error(String(error), { cause: error });
};

// Responses aren't validated: callers say the type they expect (`get<T>`), and the body is cast to it.
const chatHttpTransport: TChatHttpTransport = {
  get: <T>(config: TChatUrlConfig, params?: object): Promise<T> => {
    const body = http.getUntyped(buildUrl(config, params), buildOptions(config)).getOrThrow();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    return (body as unknown as Promise<T>).catch((error: unknown) => {
      throw normalizeError(error);
    });
  },
  post: <T>(config: TChatUrlConfig, data?: object): Promise<T> => {
    // Every chat request body is a plain object of strings, numbers and arrays, so it's valid JSON.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const payload = (data ?? {}) as JsonSerializable;
    const body = http.postUntyped(buildUrl(config), payload, buildOptions(config)).getOrThrow();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    return (body as unknown as Promise<T>).catch((error: unknown) => {
      throw normalizeError(error);
    });
  },
};

export default chatHttpTransport;
