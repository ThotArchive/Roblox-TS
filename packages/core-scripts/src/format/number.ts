import { suffixNames, type SuffixNames as SuffixNamesType } from "@rbx/www-common/intl/number";

// Moved to @rbx/www-common/intl/number, which formats in the user's Roblox locale.
export { abbreviateNumber, formatNumber, suffixes, truncNumber } from "@rbx/www-common/intl/number";

// The old enum's name, which callers still use as both a value and a type.
export const SuffixNames = suffixNames;
export type SuffixNames = SuffixNamesType;
