/**
 * Web stand-in for StoreKit (ADR-0009): a tiny fake "App Store" in
 * localStorage so e2e can drive buy / cancel / restore without native code.
 *
 * `suito:iap-mock` holds `{ owned?: boolean, next?: 'buy' | 'cancel' |
 * 'unavailable', price?: string }`. `owned` is the store's side of the
 * entitlement (what restore and the launch check see), separate from the
 * app's own persisted `adsRemoved`. A purchase flips `owned` on unless `next`
 * says otherwise. With no key, the product resolves at ¥300 and buys succeed.
 */
export type RemoveAdsProduct = { price: string };
export type PurchaseResult = 'owned' | 'cancelled' | 'unavailable';

export const IAP_MOCK_KEY = 'suito:iap-mock';

interface MockStore {
  owned?: boolean;
  next?: 'buy' | 'cancel' | 'unavailable';
  price?: string;
}

function read(): MockStore {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(IAP_MOCK_KEY) ?? '{}') as MockStore;
  } catch {
    return {};
  }
}

function write(store: MockStore) {
  try {
    globalThis.localStorage?.setItem(IAP_MOCK_KEY, JSON.stringify(store));
  } catch {
    /* private mode: the purchase still succeeds for this session */
  }
}

export async function fetchRemoveAdsProduct(): Promise<RemoveAdsProduct | null> {
  const store = read();
  if (store.next === 'unavailable') return null;
  return { price: store.price ?? '¥300' };
}

export async function purchaseRemoveAds(): Promise<PurchaseResult> {
  const store = read();
  if (store.next === 'unavailable') return 'unavailable';
  if (store.next === 'cancel') return 'cancelled';
  write({ ...store, owned: true });
  return 'owned';
}

export async function checkRemoveAdsOwned(): Promise<boolean | null> {
  return read().owned === true;
}

export async function restoreRemoveAds(): Promise<boolean | null> {
  return read().owned === true;
}
