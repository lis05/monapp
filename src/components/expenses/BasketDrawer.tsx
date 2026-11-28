import { useLiveQuery } from 'dexie-react-hooks';
import { Minus, Plus, ScanBarcode, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { db, formatLocalDate, roundCurrency, saveTripFromBasket } from '../../db/database';
import type { BasketItem, BasketState, Product } from '../../types';
import { Modal } from '../layout/Modal';

interface BasketDrawerProps {
  open: boolean;
  onClose: () => void;
  basket: BasketState;
  totalAmount: number;
  currency: string;
  onSetShopId: (shopId: string | null) => void;
  onSetNote: (note: string) => void;
  onAddItem: (item: Omit<BasketItem, 'id'>, shopId?: string | null) => void;
  onUpdateItem: (id: string, patch: Partial<Pick<BasketItem, 'quantity' | 'unitPrice'>>) => void;
  onRemoveItem: (id: string) => void;
  onClearBasket: () => void;
  onOpenScanner: () => void;
  onNotify: (msg: string) => void;
}

export function BasketDrawer({
  open,
  onClose,
  basket,
  totalAmount,
  currency,
  onSetShopId,
  onSetNote,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  onClearBasket,
  onOpenScanner,
  onNotify,
}: BasketDrawerProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const products = useLiveQuery(() => db.products.toArray(), [], []);
  const shopPrices = useLiveQuery(() => db.shopPrices.toArray(), [], []);

  const [date, setDate] = useState(formatLocalDate());
  const [productQuery, setProductQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDate(formatLocalDate());
    }
  }, [open]);

  const activeShops = useMemo(() => shops.filter((s) => s.active), [shops]);

  const priceLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const sp of shopPrices) {
      map.set(`${sp.productId}:${sp.shopId}`, sp.price);
    }
    return map;
  }, [shopPrices]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 12);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.includes(q)) ||
          (p.brand && p.brand.toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [products, productQuery]);

  const handleShopChange = (nextShopId: string | null) => {
    onSetShopId(nextShopId);
    if (!nextShopId) return;
    // Auto-fill known shop prices for items already in basket
    for (const item of basket.items) {
      if (item.productId) {
        const known = priceLookup.get(`${item.productId}:${nextShopId}`);
        if (typeof known === 'number') {
          onUpdateItem(item.id, { unitPrice: known });
        }
      }
    }
  };

  const handlePickProduct = (p: Product) => {
    const knownPrice = basket.shopId ? priceLookup.get(`${p.id}:${basket.shopId}`) ?? 0 : 0;
    onAddItem(
      {
        productId: p.id,
        barcode: p.barcode,
        title: p.name,
        categoryId: p.categoryId,
        unitPrice: knownPrice,
        quantity: 1,
        unit: p.unit,
        imageUrl: p.imageUrl,
      },
      basket.shopId
    );
    setShowPicker(false);
    setProductQuery('');
  };

  const handleSaveTrip = async () => {
    if (basket.items.length === 0) return;
    setSaving(true);
    try {
      await saveTripFromBasket(basket.shopId, basket.items, date, basket.note);
      onNotify(`Saved trip (${totalAmount.toFixed(2)} ${currency})`);
      onClearBasket();
      onClose();
    } catch (err) {
      console.error('Failed to save trip:', err);
      onNotify(`Failed to save trip: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Shopping Basket"
      subtitle="Scan or add items to save together as a receipt"
    >
      {/* Shop & Date */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Shop
          </label>
          <select
            value={basket.shopId ?? ''}
            onChange={(e) => handleShopChange(e.target.value || null)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
          >
            <option value="">Select shop...</option>
            {activeShops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Trip Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Add Actions */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenScanner();
          }}
          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <ScanBarcode className="w-4 h-4" />
          Scan Barcode
        </button>
        <button
          type="button"
          onClick={() => setShowPicker((v) => !v)}
          className="flex-1 py-2.5 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Search className="w-4 h-4" />
          Pick Saved / Custom
        </button>
      </div>

      {/* Inline Product Picker */}
      {showPicker && (
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
          <input
            type="text"
            value={productQuery}
            onChange={(e) => setProductQuery(e.target.value)}
            placeholder="Search saved or custom products..."
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none focus:border-emerald-500"
          />
          <div className="max-h-40 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
            {filteredProducts.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2 text-center">No matching products</p>
            ) : (
              filteredProducts.map((p) => {
                const pPrice = basket.shopId ? priceLookup.get(`${p.id}:${basket.shopId}`) : undefined;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePickProduct(p)}
                    className="w-full py-2 px-2 flex items-center justify-between text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-xs"
                  >
                    <span className="font-medium truncate pr-2">{p.name}</span>
                    <span className="text-zinc-500 shrink-0">
                      {pPrice !== undefined ? `${pPrice.toFixed(2)} ${currency}` : p.unit}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Basket Items */}
      {basket.items.length === 0 ? (
        <div className="py-8 text-center space-y-2 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl">
          <ShoppingBag className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-medium text-zinc-500">Your basket is empty</p>
          <p className="text-xs text-zinc-400">Scan barcodes or pick custom products to build a trip</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
          {basket.items.map((item) => {
            const lineTotal = roundCurrency(item.unitPrice * item.quantity);
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium leading-snug">{item.title}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="text-zinc-400 hover:text-rose-500 p-1"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.unitPrice === 0 ? '' : item.unitPrice}
                      placeholder="0.00"
                      onChange={(e) =>
                        onUpdateItem(item.id, {
                          unitPrice: Number.parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
                    />
                    <span className="text-xs text-zinc-500">{currency}</span>
                  </div>

                  <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-1">
                    <button
                      type="button"
                      onClick={() => {
                        const step = item.unit === 'pcs' ? 1 : 0.1;
                        onUpdateItem(item.id, {
                          quantity: Math.max(step, roundCurrency(item.quantity - step)),
                        });
                      }}
                      className="p-1 text-zinc-500"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-semibold px-1.5">
                      {item.quantity} {item.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const step = item.unit === 'pcs' ? 1 : 0.1;
                        onUpdateItem(item.id, { quantity: roundCurrency(item.quantity + step) });
                      }}
                      className="p-1 text-zinc-500"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <span className="text-sm font-semibold tabular-nums">
                    {lineTotal.toFixed(2)} {currency}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {basket.items.length > 0 && (
        <>
          <input
            type="text"
            value={basket.note}
            onChange={(e) => onSetNote(e.target.value)}
            placeholder="Trip note (optional)..."
            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none focus:border-emerald-500"
          />

          <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500">Total ({basket.items.length} items)</p>
              <p className="text-xl font-bold text-emerald-500 tabular-nums">
                {totalAmount.toFixed(2)} {currency}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClearBasket}
                className="px-3 py-2.5 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveTrip()}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
              >
                Save Trip
              </button>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
