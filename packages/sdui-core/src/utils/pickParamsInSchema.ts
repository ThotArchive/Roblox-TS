/**
 * Drops every key that is not in `allowedNames`, and any `undefined` value.
 * Values keep their type. The SDUI analytics context carries many more fields
 * than the event schemas store, so this keeps them out of the request.
 */
export function pickParamsInSchema<V>(
  params: Readonly<Record<string, V>>,
  allowedNames: ReadonlySet<string>,
): Record<string, V> {
  const picked: Record<string, V> = {};

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && allowedNames.has(key)) {
      picked[key] = value;
    }
  });

  return picked;
}
