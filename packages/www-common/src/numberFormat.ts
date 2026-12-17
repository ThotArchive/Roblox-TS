/**
 * Number formatting in the user's Roblox locale, for code outside React on both websites.
 *
 * `@rbx/core-scripts/format/number` re-exports these. Without an explicit locale they format in
 * the document locale (`getLocaleFromDocument` in `./intl`), not the browser's, so a user with Roblox in
 * German sees `1.234` even with an English browser.
 *
 * The Next.js server has no document, so there they format in `en-us`. A server-rendered component
 * should pass `useLocale()` from `@rbx/www-common/i18n` as `locale`, the request locale on Next.js,
 * or the client renders different text and hydration fails.
 */
import { format } from "./intl";

/**
 * Formats `value` in `locale`, or in the document locale when `locale` is omitted. Returns
 * `value.toString()` when `Intl` rejects the locale or options.
 */
const formatInLocale = (
  value: number,
  locale?: string,
  style?: Intl.NumberFormatOptions["style"],
  currency?: string,
): string => {
  if (!locale) {
    return format.number(value, { style, currency });
  }
  try {
    return new Intl.NumberFormat(locale, { style, currency }).format(value);
  } catch {
    return value.toString();
  }
};

/**
 * @deprecated In React components, use `useFormatter().number()` from `@rbx/www-common/i18n`,
 * which formats in the provider's locale on both websites, the Next.js server included.
 */
export const formatNumber = formatInLocale;

const oneThousand = 1000;
const tenThousand = 10000;
const oneMillion = 1000000;
const oneBillion = 1000000000;
const oneTrillion = 1000000000000;

// An object, not an enum. Members are typed as the union, like enum members, so
// `suffixType = suffixNames.withoutPlus` still accepts `withPlus`.
export type SuffixNames = "withPlus" | "withoutPlus";
export const suffixNames: { readonly withPlus: SuffixNames; readonly withoutPlus: SuffixNames } = {
  withPlus: "withPlus",
  withoutPlus: "withoutPlus",
};

export const suffixes: Record<SuffixNames, string[]> = {
  withPlus: ["", "K+", "M+", "B+", "T+"],
  withoutPlus: ["", "K", "M", "B", "T"],
};

/*
 * Truncate number into without rounding, such as 567 => 567, 1,120 => 1,120 as default threshold, 33,890,133 => 33M+
 */
export const truncNumber = (
  value: number,
  abbreviationThreshold?: number,
  suffixType?: SuffixNames,
  digitsAfterDecimalPoint?: number,
  locale?: string,
): string => {
  const newValue = `${value}`;

  const threshold = abbreviationThreshold ?? tenThousand;

  if (value < threshold) {
    return formatInLocale(value, locale);
  }

  const suffix = suffixType ? suffixes[suffixType] : suffixes[suffixNames.withPlus];
  let numOfTrimmedChars = 12;
  const power = Math.floor(Math.log(value) / Math.log(oneThousand));
  // Max index is `suffix.length - 1`.
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const append = suffix[Math.min(power, suffix.length - 1)]!;

  if (value < oneMillion) {
    numOfTrimmedChars = 3;
  } else if (value < oneBillion) {
    numOfTrimmedChars = 6;
  } else if (value < oneTrillion) {
    numOfTrimmedChars = 9;
  }

  const beforeDecimalPlaceLength = newValue.length - numOfTrimmedChars;
  const afterDecimalPlace = !digitsAfterDecimalPoint
    ? ""
    : `.${newValue.substring(
        beforeDecimalPlaceLength,
        beforeDecimalPlaceLength + digitsAfterDecimalPoint,
      )}`;
  return newValue.substring(0, beforeDecimalPlaceLength) + afterDecimalPlace + append;
};

/*
 * Abbreviate number into at most 4 digits, such as 567 => 567, 1,120 => 1.1K, 33,890,133 => 33.9M
 * when isFormatEnabledUnderThreshold is true, means we will do only number format for the input instead of abbreviation
 */
export const abbreviateNumber = (
  value: number,
  suffixType?: SuffixNames,
  abbreviationThreshold?: number,
  isFormatEnabledUnderThreshold?: boolean,
  locale?: string,
): string => {
  let newValue = `${value}`;
  if (abbreviationThreshold && value < abbreviationThreshold) {
    return isFormatEnabledUnderThreshold ? formatInLocale(value, locale) : newValue;
  }
  const suffix = suffixType ? suffixes[suffixType] : suffixes[suffixNames.withoutPlus];
  const maxSuffixNum = Math.ceil(newValue.length / 3);
  const maxDecPlaces = oneThousand ** maxSuffixNum;
  const maxShortValue = Math.round((value / maxDecPlaces) * 10) / 10;

  const minSuffixNum = maxSuffixNum - 1;
  const minDecPlaces = oneThousand ** minSuffixNum;
  const minShortValue = Math.round((value / minDecPlaces) * 10) / 10;

  if (minShortValue >= oneThousand) {
    // TODO: old, migrated code
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    newValue = maxShortValue.toString() + suffix[maxSuffixNum]!;
  } else {
    // TODO: old, migrated code
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    newValue = minShortValue.toString() + suffix[minSuffixNum]!;
  }
  return newValue;
};
