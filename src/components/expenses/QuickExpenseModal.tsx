import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, formatLocalDate, recordSingleExpense } from '../../db/database';
import { Modal } from '../layout/Modal';

interface QuickExpenseModalProps {
  open: boolean;
  onClose: () => void;
  currency: string;
  onNotify: (msg: string) => void;
}

export function QuickExpenseModal({
  open,
  onClose,
  currency,
  onNotify,
}: QuickExpenseModalProps) {
  const shops = useLiveQuery(() => db.shops.orderBy('sortOrder').toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);

  const activeShops = useMemo(() => shops.filter((s) => s.active), [shops]);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('dining');
  const [shopId, setShopId] = useState<string>('');
  const [date, setDate] = useState(formatLocalDate());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle('');
      setAmount('');
      setCategoryId('dining');
      setShopId('');
      setDate(formatLocalDate());
      setNote('');
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number.parseFloat(amount.replace(',', '.'));
    if (!title.trim()) {
      onNotify('Enter an expense title');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      onNotify('Enter a valid amount');
      return;
    }

    setSaving(true);
    try {
      await recordSingleExpense({
        productId: null,
        shopId: shopId || null,
        title: title.trim(),
        categoryId,
        unitPrice: parsedAmount,
        quantity: 1,
        unit: 'pcs',
        date,
        note,
      });
      onNotify(`Logged ${parsedAmount.toFixed(2)} ${currency}`);
      onClose();
    } catch (err) {
      console.error('Failed to save expense:', err);
      onNotify(`Failed to save expense: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Quick Expense" subtitle="Non-barcode or one-off spending">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Coffee, Rent, Uber, Lunch"
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Amount ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-base font-semibold focus:outline-none focus:border-emerald-500"
              required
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
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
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
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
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
              Shop (optional)
            </label>
            <select
              value={shopId}
              onChange={(e) => setShopId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
            >
              <option value="">No shop / Other</option>
              {activeShops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Note (optional)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional details..."
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:border-emerald-500"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition-colors"
        >
          Save Expense
        </button>
      </form>
    </Modal>
  );
}
