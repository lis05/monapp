import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEED_SHOPS } from '../db/seed';
import {
  getExternalLookupLinks,
  lookupBarcodeOnline,
  matchShopName,
} from '../services/barcodeLookup';

describe('barcodeLookup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('matches Polish shop names ignoring diacritics', () => {
    expect(matchShopName('Żabka', SEED_SHOPS)).toBe('shop_zabka');
    expect(matchShopName('Zabka Polska', SEED_SHOPS)).toBe('shop_zabka');
    expect(matchShopName('Biedronka Warszawa', SEED_SHOPS)).toBe('shop_biedronka');
  });

  it('parses Open Food Facts product and Open Prices PLN data', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('world.openfoodfacts.org')) {
        return new Response(
          JSON.stringify({
            status: 1,
            product: {
              product_name_pl: 'Czekolada Mleczna',
              brands: 'Milka',
              quantity: '100g',
              image_front_small_url: 'https://example.com/img.jpg',
              categories_tags: ['en:chocolates'],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('prices.openfoodfacts.org')) {
        return new Response(
          JSON.stringify({
            items: [
              { price: 5.49, currency: 'PLN', location_name: 'Biedronka', date: '2026-11-01' },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ status: 0 }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const res = await lookupBarcodeOnline('7622210449283', SEED_SHOPS);
    expect(res.found).toBe(true);
    expect(res.name).toBe('Milka Czekolada Mleczna 100g');
    expect(res.categoryId).toBe('snacks');
    expect(res.communityPrices).toHaveLength(1);
    expect(res.communityPrices[0].matchedShopId).toBe('shop_biedronka');
    expect(res.communityPrices[0].price).toBe(5.49);

    const openPricesCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('prices.openfoodfacts.org')
    );
    expect(String(openPricesCall?.[0])).toContain('size=20');
    expect(String(openPricesCall?.[0])).toContain('order_by=-date');
  });

  it('handles offline errors gracefully', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('Network down');
    }));
    const res = await lookupBarcodeOnline('5900000000000', SEED_SHOPS);
    expect(res.found).toBe(false);
    expect(res.offline).toBe(true);
    expect(res.communityPrices).toEqual([]);
  });

  it('builds Ceneo, Allegro, and Google lookup URLs', () => {
    const links = getExternalLookupLinks('5900512320102');
    expect(links.ceneo).toContain('5900512320102');
    expect(links.allegro).toContain('5900512320102');
    expect(links.google).toContain('5900512320102');
  });
});
