import type { BarcodeLookupResult, CommunityPrice, Shop } from '../types';
import { mapExternalCategories } from './categoryMapper';

const TIMEOUT_MS = 6000;

export function normalizeShopString(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]/g, '');
}

export function matchShopName(locationName: string, shops: Shop[]): string | undefined {
  const normLoc = normalizeShopString(locationName);
  if (!normLoc) return undefined;
  for (const shop of shops) {
    const normShop = normalizeShopString(shop.name);
    if (!normShop) continue;
    if (normLoc === normShop || normLoc.includes(normShop) || normShop.includes(normLoc)) {
      return shop.id;
    }
  }
  return undefined;
}

async function fetchWithTimeout(url: string, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface OffProductPayload {
  status?: number;
  product?: {
    product_name?: string;
    product_name_pl?: string;
    brands?: string;
    quantity?: string;
    image_front_small_url?: string;
    image_small_url?: string;
    categories_tags?: string[];
  };
}

interface OpenPricesItem {
  price?: number;
  currency?: string;
  location_name?: string;
  location?: {
    name?: string;
    osm_name?: string;
    osm_display_name?: string;
  };
  date?: string;
}

function formatProductName(p: NonNullable<OffProductPayload['product']>): string {
  const baseName = (p.product_name_pl || p.product_name || '').trim();
  const brand = (p.brands || '').split(',')[0].trim();
  const qty = (p.quantity || '').trim();

  let title = baseName;
  if (!title && brand) {
    title = brand;
  } else if (brand && !title.toLowerCase().includes(brand.toLowerCase())) {
    title = `${brand} ${title}`;
  }

  if (qty && title && !title.toLowerCase().includes(qty.toLowerCase())) {
    title = `${title} ${qty}`;
  }
  return title.trim();
}

async function fetchOpenPrices(barcode: string, shops: Shop[]): Promise<CommunityPrice[]> {
  try {
    const url = `https://prices.openfoodfacts.org/api/v1/prices?product_code=${encodeURIComponent(
      barcode
    )}&currency=PLN&size=20&order_by=-date`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: OpenPricesItem[] };
    const items = Array.isArray(data.items) ? data.items : [];

    const byLocation = new Map<string, CommunityPrice>();
    for (const item of items) {
      if (typeof item.price !== 'number' || !Number.isFinite(item.price)) continue;
      const locName = (
        item.location_name ||
        item.location?.osm_name ||
        item.location?.name ||
        item.location?.osm_display_name ||
        'Community'
      ).trim();
      const matchedShopId = matchShopName(locName, shops);
      const key = matchedShopId || locName.toLowerCase();
      if (!byLocation.has(key)) {
        byLocation.set(key, {
          price: Math.round(item.price * 100) / 100,
          currency: item.currency || 'PLN',
          locationName: locName,
          matchedShopId,
          date: item.date,
        });
      }
    }
    return Array.from(byLocation.values());
  } catch {
    return [];
  }
}

export async function lookupBarcodeOnline(
  rawBarcode: string,
  shops: Shop[] = []
): Promise<BarcodeLookupResult> {
  const barcode = rawBarcode.trim();
  const fields =
    'code,product_name,product_name_pl,brands,quantity,image_front_small_url,image_small_url,categories_tags';
  const endpoints: Array<{ db: 'food' | 'beauty' | 'products'; url: string }> = [
    {
      db: 'food',
      url: `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`,
    },
    {
      db: 'beauty',
      url: `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`,
    },
    {
      db: 'products',
      url: `https://world.openproductsfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`,
    },
  ];

  const pricesPromise = fetchOpenPrices(barcode, shops);
  let networkFailed = true;

  for (const ep of endpoints) {
    try {
      const res = await fetchWithTimeout(ep.url);
      networkFailed = false;
      if (!res.ok) continue;
      const json = (await res.json()) as OffProductPayload;
      if (json.status === 1 && json.product) {
        const name = formatProductName(json.product) || `Product ${barcode}`;
        const categoryId = mapExternalCategories(json.product.categories_tags ?? [], ep.db, name);
        const communityPrices = await pricesPromise;
        return {
          found: true,
          barcode,
          name,
          brand: json.product.brands?.split(',')[0]?.trim() || undefined,
          imageUrl: json.product.image_front_small_url || json.product.image_small_url || undefined,
          categoryId,
          sourceDb: ep.db,
          communityPrices,
        };
      }
    } catch {
      // Try next database or fall back gracefully
    }
  }

  const communityPrices = await pricesPromise;
  return {
    found: false,
    offline: networkFailed,
    barcode,
    communityPrices,
  };
}

export function getExternalLookupLinks(barcode: string) {
  const encoded = encodeURIComponent(barcode.trim());
  return {
    ceneo: `https://www.ceneo.pl/;szukaj-${encoded}`,
    allegro: `https://allegro.pl/listing?string=${encoded}`,
    google: `https://www.google.com/search?q=${encodeURIComponent(`${barcode.trim()} cena`)}`,
  };
}
