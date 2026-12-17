import type { PurchaseSurface } from "../../../../../react/itemPurchase/types/purchase";

/*
 * The purchase surface the upsell was opened from, kept like the offer ids in
 * upsellOffersStore so the auto-purchase after the Buy Robux redirect reports the
 * same surface as the purchase it retries.
 */
const STORAGE_KEY_PREFIX = "RBXUpsellSurface:";

function storageKey(upsellUuid: string): string {
  return `${STORAGE_KEY_PREFIX}${upsellUuid}`;
}

export function writeUpsellSurface(upsellUuid: string, surface: PurchaseSurface | undefined): void {
  if (!upsellUuid || !surface) {
    return;
  }
  try {
    window.sessionStorage.setItem(storageKey(upsellUuid), JSON.stringify(surface));
  } catch {
    // The auto-purchase is sent without a surface.
  }
}

/** Reads and removes the stored surface so a later flow can't replay it. */
export function takeUpsellSurface(upsellUuid: string | undefined): PurchaseSurface | undefined {
  if (!upsellUuid) {
    return undefined;
  }
  try {
    const raw = window.sessionStorage.getItem(storageKey(upsellUuid));
    window.sessionStorage.removeItem(storageKey(upsellUuid));
    return raw ? (JSON.parse(raw) as PurchaseSurface) : undefined;
  } catch {
    return undefined;
  }
}
