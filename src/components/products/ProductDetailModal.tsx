import { useLiveQuery } from 'dexie-react-hooks';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  db,
  generateId,
  recordSingleExpense,
  roundCurrency,
  upsertProductAndShopPrice,
} from '../../db/database';
import type { BasketItem, Product, UnitType } from '../../types';
import { Modal } from '../layout/Modal';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  currency: string;
  activeBasketShopId: string | null;
  onAddToBasket: (item: Omit<BasketItem, 'id'>, shopId: string | null) => void;
  onNotify: (msg: string) => void;
}

const UNITS: UnitType[] = ['pcs', 'kg', 'g', 'l', 'ml'];

export function ProductDetailModal({
  product,
  onClose,
  currency,
  activeBasketShopId,
  onAddToBasket,
  onNotify,
}: ProductDetailModalProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);
  const shopPrices = useLiveQuery(
    () => (product ? db.shopPrices.where('productId').equals(product.id).toArray() : []),
    [product?.id],
    []
  );

  const activeShops = useMemo(() => shops.filter((s) => s.active), [shops]);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('food');
  const [unit, setUnit] = useState<UnitType>('pcs');
  const [newShopId, setNewShopId] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [quickQty, setQuickQty] = useState(1);

  useEffect(() => {
    if (!product) return;
    setName(product.name);
    setCategoryId(product.categoryId);
    setUnit(product.unit);
    setNewShopId(activeBasketShopId ?? activeShops[0]?.id ?? '');
    setNewPrice('');
    setQuickQty(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  useEffect(() => {
    if (product && !newShopId) {
      const fallback = activeBasketShopId ?? activeShops[0]?.id ?? '';
      if (fallback) setNewShopId(fallback);
    }
  }, [product, newShopId, activeBasketShopId, activeShops]);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  const handleSaveDetails = async () => {
    if (!product) return;
    try {
      await upsertProductAndShopPrice({
        ...product,
        name: name.trim() || product.name,
        categoryId,
        unit,
      });
      onNotify('Product updated');
      onClose();
    } catch (err) {
      console.error('Failed to update product:', err);
      onNotify(`Failed to update product: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleSetShopPrice = async () => {
    if (!product || !newShopId) return;
    const parsed = Number.parseFloat(newPrice.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) {
      onNotify('Enter a valid price');
      return;
    }
    try {
      const existing = shopPrices.find((sp) => sp.shopId === newShopId);
      await db.shopPrices.put({
        id: existing?.id ?? generateId('sp'),
        productId: product.id,
        shopId: newShopId,
        price: roundCurrency(parsed),
        updatedAt: Date.now(),
      });
      setNewPrice('');
      onNotify('Shop price saved');
    } catch (err) {
      console.error('Failed to save shop price:', err);
      onNotify(`Failed to save shop price: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDeleteShopPrice = async (id: string) => {
    try {
      await db.shopPrices.delete(id);
    } catch (err) {
      console.error('Failed to delete shop price:', err);
      onNotify(`Failed to delete shop price: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDeleteProduct = async () => {
    if (!product) return;
    try {
      await db.transaction('rw', db.products, db.shopPrices, async () => {
        await db.shopPrices.where('productId').equals(product.id).delete();
        await db.products.delete(product.id);
      });
      onNotify('Product deleted');
      onClose();
    } catch (err) {
      console.error('Failed to delete product:', err);
      onNotify(`Failed to delete product: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleQuickLog = async (shopId: string, price: number) => {
    if (!product) return;
    try {
      await recordSingleExpense({
        productId: product.id,
        shopId,
        title: name.trim() || product.name,
        categoryId,
        unitPrice: price,
        quantity: quickQty,
        unit,
      });
      onNotify(`Logged ${roundCurrency(price * quickQty).toFixed(2)} ${currency}`);
      onClose();
    } catch (err) {
      console.error('Failed to log purchase:', err);
      onNotify(`Failed to log purchase: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleQuickBasket = (shopId: string, price: number) => {
    if (!product) return;
    onAddToBasket(
      {
        productId: product.id,
        barcode: product.barcode,
        title: name.trim() || product.name,
        categoryId,
        unitPrice: price,
        quantity: quickQty,
        unit,
        imageUrl: product.imageUrl,
      },
      shopId
    );
    onNotify(`Added ${name.trim() || product.name} to basket`);
    onClose();
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title={product?.name ?? 'Product Details'}
      subtitle={product?.barcode ? `Barcode: ${product.barcode}` : 'Custom product (no barcode)'}
    >
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as UnitType)}
              className="px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Saved Shop Prices */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Saved Shop Prices
            </span>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-zinc-500">Qty:</span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={quickQty}
                onChange={(e) => setQuickQty(Math.max(0.1, Number(e.target.value) || 1))}
                className="w-14 px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-center font-semibold"
              />
            </div>
          </div>

          {shopPrices.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">No shop prices saved yet.</p>
          ) : (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
              {shopPrices.map((sp) => {
                const shop = shopMap.get(sp.shopId);
                return (
                  <div key={sp.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: shop?.color ?? '#71717a' }}
                      />
                      <span className="text-xs font-medium truncate">{shop?.name ?? sp.shopId}</span>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {sp.price.toFixed(2)} {currency}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleQuickLog(sp.shopId, sp.price)}
                        className="px-2 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-semibold"
                      >
                        Log
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickBasket(sp.shopId, sp.price)}
                        className="p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200"
                        title="Add to basket"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteShopPrice(sp.id)}
                        className="p-1 text-zinc-400 hover:text-rose-500"
                        title="Remove price"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add / Update Shop Price */}
          <div className="flex gap-2">
            <select
              value={newShopId}
              onChange={(e) => setNewShopId(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
            >
              {activeShops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              min="0"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              placeholder={`Price (${currency})`}
              className="w-24 px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
            />
            <button
              type="button"
              onClick={() => void handleSetShopPrice()}
              className="px-3 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold"
            >
              Set
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => void handleDeleteProduct()}
            className="px-3 py-2 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1"
          >
            <Trash2 className="w-4 h-4" />
            Delete Product
          </button>
          <button
            type="button"
            onClick={() => void handleSaveDetails()}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold"
          >
            Save Changes
          </button>
        </div>
      </div>
    </Modal>
  );
}
