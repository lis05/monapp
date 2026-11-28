import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, ensureDbOpen, generateId, roundCurrency } from '../../db/database';
import type { Budget } from '../../types';
import { Modal } from '../layout/Modal';

interface BudgetModalProps {
  open: boolean;
  onClose: () => void;
  editingBudget: Budget | null;
  currency: string;
  onNotify: (msg: string) => void;
}

export function BudgetModal({
  open,
  onClose,
  editingBudget,
  currency,
  onNotify,
}: BudgetModalProps) {
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], []);

  const [categoryId, setCategoryId] = useState('__overall__');
  const [limit, setLimit] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingBudget) {
      setCategoryId(editingBudget.categoryId);
      setLimit(String(editingBudget.monthlyLimit));
    } else {
      setCategoryId('__overall__');
      setLimit('');
    }
  }, [open, editingBudget]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseFloat(limit.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onNotify('Enter a valid monthly limit');
      return;
    }

    try {
      await ensureDbOpen();
      const existing = await db.budgets.where('categoryId').equals(categoryId).first();
      await db.budgets.put({
        id: existing?.id ?? editingBudget?.id ?? generateId('bud'),
        categoryId,
        monthlyLimit: roundCurrency(parsed),
        active: true,
      });
      onNotify('Monthly budget saved');
      onClose();
    } catch (err) {
      console.error('Failed to save budget:', err);
      onNotify(`Failed to save budget: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDelete = async () => {
    if (!editingBudget) return;
    try {
      await ensureDbOpen();
      await db.budgets.delete(editingBudget.id);
      onNotify('Budget removed');
      onClose();
    } catch (err) {
      console.error('Failed to delete budget:', err);
      onNotify(`Failed to delete budget: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingBudget ? 'Edit Monthly Budget' : 'New Monthly Budget'}
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Scope
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={Boolean(editingBudget)}
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm disabled:opacity-60"
          >
            <option value="__overall__">Overall Monthly Budget</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            Monthly Limit ({currency})
          </label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            placeholder="e.g. 1500"
            className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-base font-semibold"
            required
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          {editingBudget ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="px-3.5 py-2.5 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          ) : (
            <div />
          )}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold"
          >
            Save Budget
          </button>
        </div>
      </form>
    </Modal>
  );
}
