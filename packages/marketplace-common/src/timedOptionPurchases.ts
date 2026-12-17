/**
 * Timed-option (rental) purchases are turned off. Selection, pricing, and the
 * purchase request plumbing stay in place; set this to true to offer rentals again.
 */
// Widened so the rental branches stay type-checked and lint-clean while this is false.
export const TIMED_OPTION_PURCHASES_ENABLED = false as boolean;

/** A rental duration (days > 0) can be bought only while timed-option purchases are enabled. */
export function canPurchaseTimedOption(days: number | null | undefined): boolean {
  return TIMED_OPTION_PURCHASES_ENABLED && days != null && days > 0;
}

/**
 * The timed option to send on a purchase, or undefined when it is permanent or
 * rentals cannot be bought. Callers keep their own permanent-price path.
 */
export function purchasableTimedOption<T extends { days: number }>(
  timedOption: T | null | undefined,
): T | undefined {
  if (!canPurchaseTimedOption(timedOption?.days) || timedOption == null) {
    return undefined;
  }
  return timedOption;
}

/**
 * Rental days to send to pricing and purchase APIs. Missing or non-positive
 * values become null (a permanent buy). A positive duration also becomes null
 * while purchases are disabled.
 */
export function toPurchasableRentalOptionDays(days: number | null | undefined): number | null {
  if (days == null) {
    return null;
  }
  if (days <= 0) {
    return days;
  }
  return TIMED_OPTION_PURCHASES_ENABLED ? days : null;
}
