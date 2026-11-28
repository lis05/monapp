import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, upsertProductAndShopPrice } from '../../db/database';
import type { UnitType } from '../../types';
import { Modal } from '../layout/Modal';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  currency: string;
  onNotify: (msg: string) => void;
}

const UNITS: UnitType[] = ['pcs', 'kg', 'g', 'l', 'ml'];

export function ProductFormModal({
  open,
  onClose,
  currency,
  onNotify,
}: ProductFormModalProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);

  const activeShops = useMemo(() => shops.filter((s) => s.active), [shops]);

  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState('food');
  const [unit, setUnit] = useState<UnitType>('kg');
  const [initialShopId, setInitialShopId] = useState('');
  const [initialPrice, setInitialPrice] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setBarcode('');
      setCategoryId('food');
      setUnit('kg');
      setInitialShopId(activeShops[0]?.id ?? '');
      setInitialPrice('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && !initialShopId && activeShops.length > 0) {
      setInitialShopId(activeShops[0].id);
    }
  }, [open, initialShopId, activeShops]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('Enter a product name');
      return;
    }

    const parsedPrice = Number.parseFloat(initialPrice.replace(',', '.'));
    const hasPrice = Number.isFinite(parsedPrice) && parsedPrice >= 0;

    try {
      await upsertProductAndShopPrice(
        {
          barcode: barcode.trim() || null,
          name: name.trim(),
          categoryId,
          unit,
          isCustom: !barcode.trim(),
        },
        initialShopId || null,
        hasPrice ? parsedPrice : null
      );
      onNotify('Product saved to database');
      onClose();
    } catch (err) {
      console.error('Failed to create product:', err);
      onNotify(`Failed to create product: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Custom Product"
      subtitle="For loose produce, bakery items, or any product without a barcode"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Product Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Loose Bananas, Fresh Bread"
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Default Unit
            </label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as UnitType)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Barcode (optional)
          </label>
          <input
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Leave empty if none"
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
        </div>

        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
            Initial Shop Price (optional)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={initialShopId}
              onChange={(e) => setInitialShopId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
            >
              <option value="">Select shop...</option>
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
              value={initialPrice}
              onChange={(e) => setInitialPrice(e.target.value)}
              placeholder={`Price (${currency})`}
              className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm shadow-sm"
        >
          Create Product
        </button>
      </form>
    </Modal>
  );
}
