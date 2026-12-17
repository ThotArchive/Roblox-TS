import { document } from "@rbx/core-lib/browser";
import { blackbirdMembership, parseUserId, User } from "./types";

const userFromDataset = (dataset: DOMStringMap): User | null => {
  const rawUserId = dataset.userid;
  const userId = rawUserId == null ? null : parseUserId(rawUserId);
  if (userId == null) {
    return null;
  }

  return {
    id: userId,
    userName: dataset.name,
    displayName: dataset.displayname,
    isVerified: dataset.hasverifiedbadge === "true",
    membership: dataset.membership === blackbirdMembership ? blackbirdMembership : undefined,
    isPremiumUser: dataset.ispremiumuser === "true",
    isUnder13: dataset.isunder13 === "true",
    isAuthenticated: true,
  };
};

let cachedUser: User | null | undefined;

/**
 * Gets the current user data. Returns `undefined` if the current user is unauthenticated.
 *
 * This function will always return the same value (until the page is refreshed).
 * Logging out or switching accounts will perform a page refresh.
 *
 * Prefer to use `useCurrentUser`, as that function works on both client and server.
 * This function is intended for use on the client outside of a React context.
 */
export const getCurrentUser = (): User | undefined => {
  // Note: this is the implementation for the .NET website.
  // See: @rbx/www-nextjs/user for the NextJS implementation.
  // This implementation is swapped out by the NextJS bundler if this function ends up being used in NextJS.
  if (cachedUser === undefined) {
    const dataset = document?.querySelector<HTMLMetaElement>('meta[name="user-data"]')?.dataset;
    if (dataset != null) {
      cachedUser = userFromDataset(dataset);
    }
  }
  return cachedUser ?? undefined;
};
