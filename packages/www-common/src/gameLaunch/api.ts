import * as z from "zod/mini";
import environmentUrls from "@rbx/environment-urls";
import { type AsyncResult, tryCatch } from "@rbx/core-lib";
import * as http from "@rbx/core-lib/http";
import { serialize } from "@rbx/core-lib/json";
import { Url } from "@rbx/core-lib/url";

// Built per call so importing never throws where a base URL is missing, and trimmed because
// withPath would drop matchmakingApi's /matchmaking-api base path and Next hosts end in "/".
const apiUrl = (base: string, path: string) =>
  Url.parse(`${base.replace(/\/+$/, "")}${path}`).getOrThrow();

export type ClientStatus =
  | "Unknown"
  | "BootstrapperInstalling"
  | "AppStarted"
  | "AcquiringGame"
  | "JoiningGame"
  | "InGame"
  | "LeftGame";

// Status values the API adds later read as Unknown rather than failing the parse.
const clientStatusSchema = z.object({ status: z.string() });

const knownStatuses: readonly ClientStatus[] = [
  "Unknown",
  "BootstrapperInstalling",
  "AppStarted",
  "AcquiringGame",
  "JoiningGame",
  "InGame",
  "LeftGame",
];

/**
 * How the loading dialog reads a launch's client-status: this many reads, this far apart. It offers
 * the download when the last one is still Unknown, and the install-status observer labels the
 * launch at the same read.
 */
export const clientStatusAttempts = 3;
export const clientStatusRetryDelayMs = 2500;

/**
 * Reads this browser's client-status. Never throws: a missing base URL or a failed request is an
 * `Err`. Always sends credentials.
 */
export const getClientStatus = (
  options?: http.RequestOptions,
): AsyncResult<ClientStatus, http.FetchJsonError<z.infer<typeof clientStatusSchema>>> =>
  tryCatch(
    () => apiUrl(environmentUrls.matchmakingApi, "/v1/client-status"),
    (error: unknown) => (error instanceof Error ? error : new Error(String(error))),
  )
    .andThenAsync(url =>
      http.get(url, clientStatusSchema, {
        ...options,
        credentials: "include",
      }),
    )
    .map(({ status }) => knownStatuses.find(known => known === status) ?? "Unknown");

export const resetClientStatus = async (): Promise<void> => {
  (
    await http.fetch(apiUrl(environmentUrls.matchmakingApi, "/v1/client-status"), {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: serialize({ status: "Unknown" }).value,
    })
  ).getOrThrow();
};

export const getAuthTicket = async (): Promise<string | undefined> => {
  const assertion = await http.getUntyped(
    apiUrl(environmentUrls.authApi, "/v1/client-assertion/"),
    { credentials: "include" },
  );
  const response = await http.fetch(apiUrl(environmentUrls.authApi, "/v1/authentication-ticket/"), {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: serialize((assertion.isOk() ? assertion.value : null) ?? {}).getOrThrow(),
  });
  if (response.isErr()) {
    return undefined;
  }
  const ticket = response.value.headers.get("rbx-authentication-ticket");
  if (!ticket) {
    return undefined;
  }
  return ticket;
};
