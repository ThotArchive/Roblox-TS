import type { SsoProvider } from "../types/ssoTypes";

const successKey = "sso-link-success";
const maxAgeMs = 30 * 60 * 1000;

const takeStoredProvider = (key: string): SsoProvider | undefined => {
  try {
    const value = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    if (!value) return undefined;
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("provider" in parsed) ||
      !("at" in parsed)
    )
      return undefined;
    if (
      (parsed.provider === "google" || parsed.provider === "apple") &&
      typeof parsed.at === "number" &&
      Date.now() - parsed.at >= 0 &&
      Date.now() - parsed.at <= maxAgeMs
    )
      return parsed.provider;
  } catch {
    // Ignore inaccessible or malformed storage.
  }
  return undefined;
};

// This short-lived, tab-local value is a UI hint, not proof of attempt ownership.
export const markLinkedProviderMessage = (provider: SsoProvider | undefined): void => {
  try {
    window.sessionStorage.removeItem(successKey);
    if (provider)
      window.sessionStorage.setItem(successKey, JSON.stringify({ provider, at: Date.now() }));
  } catch {
    // Navigation must still work when storage is unavailable.
  }
};

export const takeLinkedProviderMessage = (): SsoProvider | undefined =>
  takeStoredProvider(successKey);
