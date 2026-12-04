/**
 * "Remove ads" non-consumable on react-native-iap v16 (ADR-0009), ported from
 * Kanpai's `src/iap/iap.ts`. The app shows StoreKit's localized price at
 * runtime and never hardcodes one (App Store Connect sets ¥300).
 *
 * v16 specifics (they differ from older majors):
 *  - products come from fetchProducts({ skus, type }); getProducts is gone
 *  - requestPurchase is EVENT-BASED: the result arrives on
 *    purchaseUpdatedListener, not as the return value
 *  - finishTransaction MUST be called or iOS replays the transaction on
 *    every launch
 *  - restorePurchases() runs AppStore.sync, which can show an Apple ID sign-in
 *    prompt: only the Restore button may call it. The launch check reads
 *    current entitlements (getAvailablePurchases) without syncing.
 *
 * Guarded require so Jest, Expo Go and stale dev clients run without the
 * native module ('unavailable' everywhere). Web uses `iap.web.ts`.
 */
import { REMOVE_ADS_SKU } from './adConfig';

let IAP: any = null;
try {
  IAP = require('react-native-iap');
} catch {
  IAP = null;
}

export type RemoveAdsProduct = {
  /** StoreKit's localized, currency-formatted price, e.g. "¥300". */
  price: string;
};

/** Outcome of a buy, so the UI can tell "store not reachable" from "cancelled". */
export type PurchaseResult = 'owned' | 'cancelled' | 'unavailable';

const FETCH_RETRY_DELAYS_MS = [0, 800, 2000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// v16 wants one long-lived connection, not init/end per call.
let connected = false;
async function ensureConnected(): Promise<boolean> {
  if (!IAP) return false;
  if (connected) return true;
  try {
    // initConnection resolves false (rather than throwing) when StoreKit is unreachable.
    connected = (await IAP.initConnection?.()) !== false;
    return connected;
  } catch {
    return false;
  }
}

/**
 * Look the product up. Null when StoreKit can't resolve it (product not
 * "Ready to Submit", Paid Apps agreement inactive, offline). StoreKit can come
 * back empty on the first call after launch, so retry and reconnect between.
 */
export async function fetchRemoveAdsProduct(): Promise<RemoveAdsProduct | null> {
  for (const delay of FETCH_RETRY_DELAYS_MS) {
    if (delay > 0) await sleep(delay);
    if (!(await ensureConnected())) continue;
    try {
      const products = (await IAP.fetchProducts?.({ skus: [REMOVE_ADS_SKU], type: 'in-app' })) ?? [];
      const p = products.find(
        (x: any) => x?.id === REMOVE_ADS_SKU || x?.productId === REMOVE_ADS_SKU,
      );
      if (!p) continue;
      // v16: displayPrice; adjacent shapes: localizedPrice.
      return { price: String(p.displayPrice ?? p.localizedPrice ?? p.price ?? '') };
    } catch {
      connected = false; // a dropped connection throws here; reconnect next attempt
    }
  }
  return null;
}

/** Buy. Resolves 'owned' only once the entitlement is held. */
export async function purchaseRemoveAds(): Promise<PurchaseResult> {
  if (!(await ensureConnected())) return 'unavailable';
  // Resolve the product FIRST: requesting an unresolved product pops StoreKit's
  // useless "[?]" sheet. Bail out as 'unavailable' instead.
  if (!(await fetchRemoveAdsProduct())) return 'unavailable';

  const bought = await new Promise<boolean>((resolve) => {
    let settled = false;
    let updSub: any = null;
    let errSub: any = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const settle = (val: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        updSub?.remove?.();
      } catch {
        /* noop */
      }
      try {
        errSub?.remove?.();
      } catch {
        /* noop */
      }
      resolve(val);
    };

    updSub = IAP.purchaseUpdatedListener?.(async (purchase: any) => {
      if (purchase?.productId && purchase.productId !== REMOVE_ADS_SKU) return;
      try {
        await IAP.finishTransaction?.({ purchase, isConsumable: false });
      } catch {
        /* best-effort; ownership is re-checked below */
      }
      settle(true);
    });
    errSub = IAP.purchaseErrorListener?.(() => settle(false));

    Promise.resolve(
      IAP.requestPurchase?.({
        request: { apple: { sku: REMOVE_ADS_SKU }, google: { skus: [REMOVE_ADS_SKU] } },
        type: 'in-app',
      }),
    ).catch(() => settle(false));

    // The user may sit on the payment sheet; give them time, then check.
    timer = setTimeout(() => settle(false), 120_000);
  });

  if (bought || (await checkRemoveAdsOwned())) return 'owned';
  return 'cancelled';
}

/**
 * Launch re-validation: does StoreKit's current entitlement list hold the
 * product? No AppStore.sync, so it never prompts. Null = couldn't ask.
 */
export async function checkRemoveAdsOwned(): Promise<boolean | null> {
  if (!(await ensureConnected())) return null;
  try {
    const purchases =
      (await IAP.getAvailablePurchases?.({ onlyIncludeActiveItemsIOS: true })) ?? [];
    return purchases.some((p: any) => p?.productId === REMOVE_ADS_SKU || p?.id === REMOVE_ADS_SKU);
  } catch {
    return null;
  }
}

/** The Restore button: sync with the App Store (may prompt), then check. */
export async function restoreRemoveAds(): Promise<boolean | null> {
  if (!(await ensureConnected())) return null;
  try {
    await IAP.restorePurchases?.();
  } catch {
    /* sync failed or was cancelled; the entitlement list may still have it */
  }
  return checkRemoveAdsOwned();
}
