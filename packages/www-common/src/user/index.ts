import { getCurrentUser } from "./client";

export {
  parseUserId,
  userIdFromBigInt,
  userIdFromNumber,
  userIdToBigInt,
  userIdToNumber,
} from "./types";
export type { User, UserId } from "./types";

/**
 * Gets the current user data. Returns `undefined` if the current user is unauthenticated.
 *
 * This function will always return the same value (until the page is refreshed).
 * Logging out or switching accounts will perform a page refresh.
 */
export const useCurrentUser =
  // Note: this is the implementation for the .NET website.
  // See: @rbx/www-nextjs/user for the NextJS implementation.
  // This implementation is swapped out by the NextJS bundler if this function ends up being used in NextJS.
  getCurrentUser;
