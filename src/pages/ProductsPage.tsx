import { useLiveQuery } from 'dexie-react-hooks';
import { Package, Plus, ScanBarcode, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryIcon } from '../components/common/CategoryIcon';
import { db } from '../db/database';
import type { Product } from '../types';

interface ProductsPageProps {
  currency: string;
  onOpenNewProduct: () => void;
  onSelectProduct: (product: Product) => void;
  onOpenScanner: () => void;
}

export function ProductsPage({
  currency,
  onOpenNewProduct,
  onSelectProduct,
  onOpenScanner,
}: ProductsPageProps) {
  const products = useLiveQuery(() => db.products.orderBy('updatedAt').reverse().toArray(), [], []);
  const shopPrices = useLiveQuery(() => db.shopPrices.toArray(), [], []);
  const shops = useLiveQuery(() => db.shops.toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);

  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'scanned' | 'custom'>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  const pricesByProduct = useMemo(() => {
    const map = new Map<string, Array<{ shopName: string; shopColor: string; price: number }>>();
    for (const sp of shopPrices) {
      const shop = shopMap.get(sp.shopId);
      if (!shop) continue;
      if (!map.has(sp.productId)) map.set(sp.productId, []);
      map.get(sp.productId)!.push({
        shopName: shop.name,
        shopColor: shop.color,
        price: sp.price,
      });
    }
    return map;
  }, [shopPrices, shopMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (sourceFilter === 'scanned' && p.isCustom) return false;
      if (sourceFilter === 'custom' && !p.isCustom) return false;
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchBarcode = p.barcode?.toLowerCase().includes(q) ?? false;
        const matchBrand = p.brand?.toLowerCase().includes(q) ?? false;
        if (!matchName && !matchBarcode && !matchBrand) return false;
      }
      return true;
    });
  }, [products, query, sourceFilter, selectedCategoryId]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">Product Database</h1>
          <p className="text-xs text-zinc-500">
            {products.length} saved items · Scanned & custom products
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewProduct}
          className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Custom Product
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, brand, or barcode..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
        />
      </div>

      {/* Source Tabs */}
      <div className="flex gap-1.5 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        {(['all', 'scanned', 'custom'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSourceFilter(tab)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
              sourceFilter === tab
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            {tab === 'all' ? 'All' : tab === 'scanned' ? 'Barcoded' : 'Custom (No Barcode)'}
          </button>
        ))}
      </div>

      {/* Category Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategoryId('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium shrink-0 border transition-colors ${
            selectedCategoryId === 'all'
              ? 'bg-emerald-500 text-white border-emerald-500'
              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
          }`}
        >
          All Categories
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCategoryId(c.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium shrink-0 border transition-colors ${
              selectedCategoryId === c.id
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Product List */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
          <Package className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
            No products found
          </p>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={onOpenScanner}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ScanBarcode className="w-4 h-4" />
              Scan Barcode
            </button>
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
            >
              + Custom Product
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => {
            const cat = catMap.get(p.categoryId);
            const prices = pricesByProduct.get(p.id) ?? [];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProduct(p)}
                className="w-full p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 flex items-start gap-3 text-left transition-colors"
              >
                {p.imageUrl ? (
                  <img
                    src={p.imageUrl}
                    alt={p.name}
                    className="w-11 h-11 rounded-xl object-cover bg-zinc-100 dark:bg-zinc-800 shrink-0"
                  />
                ) : (
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${cat?.color ?? '#71717a'}20` }}
                  >
                    <CategoryIcon
                      name={cat?.icon}
                      color={cat?.color ?? '#71717a'}
                      className="w-5 h-5"
                    />
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold truncate">{p.name}</p>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 shrink-0">
                      {p.isCustom ? 'Custom' : p.barcode}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {cat?.name ?? 'Other'} · {p.unit}
                  </p>
                  {prices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {prices.map((pr) => (
                        <span
                          key={pr.shopName}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 text-[11px] font-medium"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: pr.shopColor }}
                          />
                          {pr.shopName}: {pr.price.toFixed(2)} {currency}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
