/**
 * The v2 encoder writes int64/uint64 fields as BigInt. Engines without BigInt
 * (e.g. Safari < 14, macOS 10.14 WKWebView) throw a ReferenceError on any
 * BigInt() call, so v2 telemetry is disabled there instead of crashing callers.
 */
export function hasBigInt(): boolean {
  return typeof BigInt === "function";
}
