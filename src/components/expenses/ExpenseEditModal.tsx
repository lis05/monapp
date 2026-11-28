import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, deleteExpenseAndUpdateTrip, updateExpenseAndSyncTrip } from '../../db/database';
import type { Expense } from '../../types';
import { Modal } from '../layout/Modal';

interface ExpenseEditModalProps {
  expense: Expense | null;
  onClose: () => void;
  currency: string;
  onNotify: (msg: string) => void;
}

export function ExpenseEditModal({
  expense,
  onClose,
  currency,
  onNotify,
}: ExpenseEditModalProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);

  const [title, setTitle] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [categoryId, setCategoryId] = useState('other');
  const [shopId, setShopId] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!expense) return;
    setTitle(expense.title);
    setUnitPrice(expense.unitPrice.toFixed(2));
    setQuantity(String(expense.quantity));
    setCategoryId(expense.categoryId);
    setShopId(expense.shopId ?? '');
    setDate(expense.date);
    setNote(expense.note ?? '');
  }, [expense]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expense) return;
    const price = Number.parseFloat(unitPrice.replace(',', '.'));
    const qty = Number.parseFloat(quantity.replace(',', '.'));
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(qty) || qty <= 0) {
      onNotify('Enter valid price and quantity');
      return;
    }

    try {
      await updateExpenseAndSyncTrip({
        ...expense,
        title: title.trim() || expense.title,
        unitPrice: price,
        quantity: qty,
        categoryId,
        shopId: shopId || null,
        date,
        note: note.trim() || undefined,
      });
      onNotify('Expense updated');
      onClose();
    } catch (err) {
      console.error('Failed to update expense:', err);
      onNotify(`Failed to update expense: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDelete = async () => {
    if (!expense) return;
    try {
      await deleteExpenseAndUpdateTrip(expense.id);
      onNotify('Expense deleted');
      onClose();
    } catch (err) {
      console.error('Failed to delete expense:', err);
      onNotify(`Failed to delete expense: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <Modal open={Boolean(expense)} onClose={onClose} title="Edit Expense">
      <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
            required
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Unit Price ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-semibold focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Quantity
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-semibold focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>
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
              Shop
            </label>
            <select
              value={shopId}
              onChange={(e) => setShopId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              <option value="">No shop / Other</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Note
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="px-3.5 py-2.5 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold"
          >
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}
