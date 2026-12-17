type TranslationValues = Record<string, string | number | Date>;

/** The legacy `translate(key, parameters, fallbackString)` shape, as in `@rbx/core-scripts/react`. */
export type LegacyTranslateFunction = (
  key: string,
  parameters?: Record<string, unknown>,
  fallbackString?: string,
) => string;

/** The parts of a `Translator` that take a runtime string key, so translators of any namespace fit. */
export type MergeableTranslator = {
  has: (key: string) => boolean;
  dynamic: (key: string, values?: TranslationValues) => string;
};

/** Keeps the legacy `parameters` that `use-intl` can format: strings, numbers and dates. */
export const toTranslationValues = (
  parameters?: Record<string, unknown>,
): TranslationValues | undefined =>
  parameters &&
  Object.fromEntries(
    Object.entries(parameters).filter(
      (entry): entry is [string, string | number | Date] =>
        typeof entry[1] === "string" || typeof entry[1] === "number" || entry[1] instanceof Date,
    ),
  );

/**
 * One legacy-style `translate` over several namespaces: the first translator that has the key
 * wins, then `fallbackString`, then `""`. To match the legacy `withTranslations` merge, where a
 * later namespace wins, pass the translators latest first.
 */
export const mergeTranslators =
  (translators: readonly MergeableTranslator[]): LegacyTranslateFunction =>
  (key, parameters, fallbackString) => {
    const translator = translators.find(t => t.has(key));
    return translator
      ? translator.dynamic(key, toTranslationValues(parameters))
      : (fallbackString ?? "");
  };
