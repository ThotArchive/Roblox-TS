import { QueryClient } from "@tanstack/react-query";

let queryClient: QueryClient | undefined;

/**
 * The query client that `SduiPageEntryPoint` and `SduiFeatureEntryPoint` render under. Shared so
 * work that runs outside React (client hint handlers) writes to the cache components read.
 */
export function getSduiQueryClient(): QueryClient {
  queryClient ??= new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
      },
    },
  });
  return queryClient;
}
