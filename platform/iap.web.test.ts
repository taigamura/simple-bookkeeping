/**
 * The web fake App Store that e2e/ads.spec.ts drives (ADR-0009).
 */
import {
  IAP_MOCK_KEY,
  checkRemoveAdsOwned,
  fetchRemoveAdsProduct,
  purchaseRemoveAds,
  restoreRemoveAds,
} from './iap.web';

const store = new Map<string, string>();
beforeAll(() => {
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});
beforeEach(() => store.clear());

it('prices the product at ¥300 by default', async () => {
  expect(await fetchRemoveAdsProduct()).toEqual({ price: '¥300' });
});

it('a purchase puts the entitlement on the account', async () => {
  expect(await checkRemoveAdsOwned()).toBe(false);
  expect(await purchaseRemoveAds()).toBe('owned');
  expect(await checkRemoveAdsOwned()).toBe(true);
  expect(await restoreRemoveAds()).toBe(true);
});

it('cancel and unavailable leave it off', async () => {
  store.set(IAP_MOCK_KEY, JSON.stringify({ next: 'cancel' }));
  expect(await purchaseRemoveAds()).toBe('cancelled');
  store.set(IAP_MOCK_KEY, JSON.stringify({ next: 'unavailable' }));
  expect(await purchaseRemoveAds()).toBe('unavailable');
  expect(await fetchRemoveAdsProduct()).toBeNull();
  expect(await restoreRemoveAds()).toBe(false);
});
