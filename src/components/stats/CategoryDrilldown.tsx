import { ArrowLeft } from 'lucide-react';
import type { CategoryBreakdownItem } from '../../services/stats';
import type { Expense, Shop } from '../../types';
import { CategoryIcon } from '../common/CategoryIcon';

interface CategoryDrilldownProps {
  category: CategoryBreakdownItem;
  expenses: Expense[];
  shops: Shop[];
  currency: string;
  onBack: () => void;
  onSelectExpense: (expense: Expense) => void;
}

export function CategoryDrilldown({
  category,
  expenses,
  shops,
  currency,
  onBack,
  onSelectExpense,
}: CategoryDrilldownProps) {
  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const catExpenses = expenses
    .filter((e) => e.categoryId === category.categoryId)
    .sort((a, b) => b.timestamp - a.timestamp);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          All Categories
        </button>
        <span className="text-sm font-bold tabular-nums">
          {category.total.toFixed(2)} {currency}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ backgroundColor: `${category.color}20` }}
        >
          <CategoryIcon name={category.icon} color={category.color} className="w-5 h-5" />
        </div>
        <div>
          <h4 className="font-semibold text-sm">{category.name}</h4>
          <p className="text-xs text-zinc-500">
            {category.count} purchases · {category.sharePercent}% of period
          </p>
        </div>
      </div>

      {/* Transactions */}
      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
        <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
          Transactions ({catExpenses.length})
        </p>
        <div className="max-h-60 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
          {catExpenses.map((e) => {
            const shop = e.shopId ? shopMap.get(e.shopId) : undefined;
            return (
              <button
                key={e.id}
                type="button"
                onClick={() => onSelectExpense(e)}
                className="w-full py-2.5 flex items-center justify-between text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 rounded-lg px-1"
              >
                <div className="min-w-0 pr-2">
                  <p className="text-xs font-medium truncate">{e.title}</p>
                  <p className="text-[11px] text-zinc-500">
                    {e.date}
                    {shop ? ` · ${shop.name}` : ''}
                  </p>
                </div>
                <span className="text-xs font-semibold tabular-nums shrink-0">
                  {e.totalAmount.toFixed(2)} {currency}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
